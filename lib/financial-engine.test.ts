import { describe, it, expect } from "vitest";
import { FinancialEngine } from "./financial-engine";
import type { Transaction, Profile, Settlement } from "@/types";

const USER_A = "11111111-1111-1111-1111-111111111111";
const USER_B = "22222222-2222-2222-2222-222222222222";
const ORG = "00000000-0000-0000-0000-000000000000";

function tx(partial: Partial<Transaction>): Transaction {
  return {
    id: "tx-1",
    organization_id: ORG,
    type: "expense",
    scope: "project",
    project_id: null,
    amount: 100,
    currency: "INR",
    category: "Food",
    description: null,
    paid_by: USER_A,
    splits: [],
    payment_method: "card",
    sync_state: "synced",
    transaction_date: new Date().toISOString(),
    created_by: USER_A,
    ...partial,
  } as Transaction;
}

const profiles: Profile[] = [
  { id: USER_A, name: "Alice", email: "a@x.com" },
  { id: USER_B, name: "Bob", email: "b@x.com" },
] as Profile[];

describe("calculateAvailableCash", () => {
  it("sums funding + income - expense for project scope", () => {
    const txs = [
      tx({ type: "funding", amount: 1000, paid_by: USER_A }),
      tx({ type: "income", amount: 500 }),
      tx({ type: "expense", amount: 300 }),
    ];
    expect(FinancialEngine.calculateAvailableCash(txs)).toBe(1200);
  });

  it("ignores personal-scope transactions", () => {
    const txs = [tx({ type: "expense", amount: 300, scope: "personal" })];
    expect(FinancialEngine.calculateAvailableCash(txs)).toBe(0);
  });
});

describe("calculateDebts", () => {
  it("records debtor -> creditor for unpaid splits", () => {
    const txs = [
      tx({
        paid_by: USER_A,
        splits: [
          { profile_id: USER_A, amount: 50 },
          { profile_id: USER_B, amount: 50, id: "split-b" },
        ],
      }),
    ];
    const debts = FinancialEngine.calculateDebts(txs, profiles, []);
    expect(debts).toHaveLength(1);
    expect(debts[0].from_id).toBe(USER_B);
    expect(debts[0].to_id).toBe(USER_A);
    expect(debts[0].amount).toBe(50);
  });

  it("nets out mutual debts between a pair", () => {
    const txs = [
      tx({
        id: "tx-1",
        paid_by: USER_A,
        splits: [
          { profile_id: USER_A, amount: 100 },
          { profile_id: USER_B, amount: 100, id: "s1" },
        ],
      }),
      tx({
        id: "tx-2",
        paid_by: USER_B,
        splits: [
          { profile_id: USER_B, amount: 40 },
          { profile_id: USER_A, amount: 40, id: "s2" },
        ],
      }),
    ];
    const debts = FinancialEngine.calculateDebts(txs, profiles, []);
    expect(debts).toHaveLength(1);
    expect(debts[0].from_id).toBe(USER_B);
    expect(debts[0].amount).toBe(60);
  });

  it("excludes confirmed settlements from outstanding debt", () => {
    const txs = [
      tx({
        paid_by: USER_A,
        splits: [
          { profile_id: USER_A, amount: 50 },
          { profile_id: USER_B, amount: 50, id: "split-b" },
        ],
      }),
    ];
    const settlements = [
      {
        split_id: "split-b",
        status: "confirmed",
        amount: 50,
      },
    ] as Settlement[];
    expect(FinancialEngine.calculateDebts(txs, profiles, settlements)).toHaveLength(0);
  });

  it("never lists the payer as their own debtor", () => {
    const txs = [
      tx({
        paid_by: USER_A,
        splits: [{ profile_id: USER_A, amount: 100, id: "s-own" }],
      }),
    ];
    expect(FinancialEngine.calculateDebts(txs, profiles, [])).toHaveLength(0);
  });

  it("ignores reversed settlements when computing outstanding debt", () => {
    const txs = [
      tx({
        paid_by: USER_A,
        splits: [
          { profile_id: USER_A, amount: 50 },
          { profile_id: USER_B, amount: 50, id: "split-b" },
        ],
      }),
    ];
    const settlements = [
      {
        split_id: "split-b",
        status: "confirmed",
        amount: 50,
        reversed_at: new Date().toISOString(),
      },
    ] as Settlement[];
    const debts = FinancialEngine.calculateDebts(txs, profiles, settlements);
    expect(debts).toHaveLength(1);
    expect(debts[0].amount).toBe(50);
  });
});

describe("calculateUserBalances", () => {
  it("shows owed-to-you when current user paid", () => {
    const txs = [
      tx({
        paid_by: USER_A,
        splits: [
          { profile_id: USER_A, amount: 50 },
          { profile_id: USER_B, amount: 50, id: "split-b" },
        ],
      }),
    ];
    const balances = FinancialEngine.calculateUserBalances(txs, profiles, [], USER_A);
    expect(balances.youOwe).toHaveLength(0);
    expect(balances.owedToYou).toHaveLength(1);
    expect(balances.owedToYou[0].profileId).toBe(USER_B);
  });

  it("shows you-owe when someone else paid", () => {
    const txs = [
      tx({
        paid_by: USER_B,
        splits: [
          { profile_id: USER_B, amount: 50 },
          { profile_id: USER_A, amount: 50, id: "split-a" },
        ],
      }),
    ];
    const balances = FinancialEngine.calculateUserBalances(txs, profiles, [], USER_A);
    expect(balances.youOwe).toHaveLength(1);
    expect(balances.youOwe[0].profileId).toBe(USER_B);
    expect(balances.owedToYou).toHaveLength(0);
  });

  it("never includes the current user as their own counterparty", () => {
    const txs = [
      tx({
        paid_by: USER_A,
        splits: [
          { profile_id: USER_A, amount: 50, id: "s-own" },
          { profile_id: USER_B, amount: 50, id: "s-b" },
        ],
      }),
    ];
    const balances = FinancialEngine.calculateUserBalances(txs, profiles, [], USER_A);
    const allIds = [...balances.youOwe, ...balances.owedToYou].map((b) => b.profileId);
    expect(allIds).not.toContain(USER_A);
  });
});

describe("getConstituentSplits", () => {
  it("returns outstanding splits where debtor owes creditor", () => {
    const t = tx({
      paid_by: USER_A,
      splits: [
        { profile_id: USER_A, amount: 50 },
        { profile_id: USER_B, amount: 50, id: "split-b" },
      ],
    });
    const results = FinancialEngine.getConstituentSplits([t], [], USER_B, USER_A);
    expect(results).toHaveLength(1);
    expect(results[0].outstanding).toBe(50);
  });

  it("returns empty when nothing is outstanding", () => {
    const t = tx({
      paid_by: USER_A,
      splits: [
        { profile_id: USER_A, amount: 50 },
        { profile_id: USER_B, amount: 50, id: "split-b" },
      ],
    });
    const settlements = [
      { split_id: "split-b", status: "confirmed", amount: 50 },
    ] as Settlement[];
    expect(FinancialEngine.getConstituentSplits([t], settlements, USER_B, USER_A)).toHaveLength(0);
  });
});
