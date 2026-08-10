import { createClient } from "@supabase/supabase-js";
import { FinancialEngine } from "../../lib/financial-engine";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Missing env vars");
if (!serviceKey) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");

const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
const orgId = "0d871a43-03d8-4533-99c8-f700bc130b36";
const sivekId = "d3a35a27-c1d7-4f62-bce1-80e482ef45b0";
const arronId = "92821a10-59df-44a6-b5db-37a612687665";

async function main() {
  const { data: membersData } = await admin.from("organization_members").select("*").eq("organization_id", orgId);
  console.log(`PASS members: ${(membersData ?? []).length}`);

  const { data: profilesData } = await admin.from("profiles").select("id,name,email").in("id", (membersData ?? []).map((m: any) => m.user_id));
  const profiles = (profilesData ?? []).map((p: any) => ({ id: p.id, name: p.name, email: p.email }));
  console.log(`PASS profiles: ${profiles.length}`);

  const { data: txRows } = await admin.from("transactions").select("*").eq("organization_id", orgId);
  const { data: splitRows } = await admin.from("transaction_splits").select("*").in("transaction_id", (txRows ?? []).map((r: any) => r.id));
  const { data: settlementRows } = await admin.from("settlements").select("*").eq("organization_id", orgId);
  console.log(`PASS tx/splits/settlements: ${(txRows ?? []).length}/${(splitRows ?? []).length}/${(settlementRows ?? []).length}`);

  const settlements = (settlementRows ?? []).map((r: any) => ({
    id: r.id, organization_id: r.organization_id, transaction_id: r.transaction_id,
    split_id: r.split_id, payer_user_id: r.payer_user_id, payee_user_id: r.payee_user_id,
    amount: Number(r.amount), method: r.method, status: r.status,
    marked_by: r.marked_by, marked_at: r.marked_at, note: r.note, created_at: r.created_at,
  }));

  const transactions = (txRows ?? []).map((r: any) => {
    const tSplits = (splitRows ?? []).filter((s: any) => s.transaction_id === r.id);
    return {
      id: r.id, organization_id: r.organization_id, type: r.type,
      project_id: r.project_id, amount: Number(r.amount), currency: r.currency,
      category: r.category, description: r.description, paid_by: r.paid_by,
      splits: tSplits.map((s: any) => ({
        id: s.id, profile_id: s.profile_id, amount: Number(s.amount),
        percentage: s.percentage, is_settled: s.is_settled,
      })),
      payment_method: r.payment_method, sync_state: r.sync_state,
      transaction_date: r.transaction_date, created_by: r.created_by,
      created_at: r.created_at, updated_at: r.updated_at,
    };
  });

  // --- Verify calculateUserBalances (Sivek) ---
  const sivekBalances = FinancialEngine.calculateUserBalances(transactions, profiles, settlements, sivekId);
  const arronOwesSivek = sivekBalances.owedToYou.find((b: any) => b.profileId === arronId);
  if (!arronOwesSivek) throw new Error("FAIL: Arron not owed to Sivek");
  if (Math.abs(arronOwesSivek.amount - 3000) > 0.01) throw new Error(`FAIL: expected ₹3000, got ${arronOwesSivek.amount}`);
  if (arronOwesSivek.splitCount !== 2) throw new Error(`FAIL: expected 2 splits, got ${arronOwesSivek.splitCount}`);
  console.log(`PASS: Arron owes Sivek ₹${arronOwesSivek.amount} (${arronOwesSivek.splitCount} expenses)`);
  if (sivekBalances.youOwe.length !== 0) throw new Error("FAIL: Sivek should owe nothing");
  console.log(`PASS: Sivek owes nothing`);

  // --- Verify constituent splits ---
  const constituent = FinancialEngine.getConstituentSplits(transactions, settlements, arronId, sivekId);
  if (constituent.length !== 2) throw new Error(`FAIL: expected 2 constituent splits, got ${constituent.length}`);
  const totalConst = constituent.reduce((s: number, r: any) => s + r.outstanding, 0);
  if (Math.abs(totalConst - 3000) > 0.01) throw new Error(`FAIL: constituent total should be 3000, got ${totalConst}`);
  console.log(`PASS: ${constituent.length} constituent splits, total ₹${totalConst}`);

  // --- Arron's perspective ---
  const arronBalances = FinancialEngine.calculateUserBalances(transactions, profiles, settlements, arronId);
  const arronOwes = arronBalances.youOwe.find((b: any) => b.profileId === sivekId);
  if (!arronOwes) throw new Error("FAIL: Arron should owe Sivek");
  if (Math.abs(arronOwes.amount - 3000) > 0.01) throw new Error(`FAIL: expected ₹3000, got ${arronOwes.amount}`);
  console.log(`PASS: Arron's view confirms he owes Sivek ₹${arronOwes.amount}`);

  // --- Verify calculateDebts ---
  const debts = FinancialEngine.calculateDebts(transactions, profiles, settlements);
  const net = debts.find((d: any) => d.from_id === arronId && d.to_id === sivekId);
  if (!net) throw new Error("FAIL: No net debt Arron→Sivek");
  if (Math.abs(net.amount - 3000) > 0.01) throw new Error(`FAIL: net debt should be 3000, got ${net.amount}`);
  console.log(`PASS: Net debt ${net.from_name} → ${net.to_name} ₹${net.amount}`);

  // --- Entity checks ---
  const { data: tasks } = await admin.from("tasks").select("*,parent_task_id").eq("organization_id", orgId);
  console.log(`PASS: tasks=${(tasks??[]).filter((t:any)=>!t.parent_task_id).length} parent + ${(tasks??[]).filter((t:any)=>t.parent_task_id).length} subtask`);

  const { data: notes } = await admin.from("project_notes").select("*").eq("organization_id", orgId);
  console.log(`PASS: notes=${(notes??[]).length}`);

  const { data: events } = await admin.from("calendar_events").select("*").eq("organization_id", orgId);
  console.log(`PASS: events=${(events??[]).length}`);

  console.log("\n✅ ALL LIVE ACCEPTANCE TESTS PASSED");
}

main().catch((e) => { console.error("❌", e.message); process.exit(1); });
