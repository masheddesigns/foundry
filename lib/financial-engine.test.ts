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

const USER_C = "33333333-3333-3333-3333-333333333333";

const trio: Profile[] = [
  ...profiles,
  { id: USER_C, name: "Cara", email: "c@x.com" },
] as Profile[];

describe("rounding and multi-way splits", () => {
  it("handles a 3-way equal split with remainder", () => {
    // 100 / 3 = 33.33 x2 + 33.34 remainder-to-last (RPC policy)
    const txs = [
      tx({
        amount: 100,
        paid_by: USER_A,
        splits: [
          { profile_id: USER_A, amount: 33.33 },
          { profile_id: USER_B, amount: 33.33, id: "s-b" },
          { profile_id: USER_C, amount: 33.34, id: "s-c" },
        ],
      }),
    ];
    const debts = FinancialEngine.calculateDebts(txs, trio, []);
    const total = debts.reduce((s, d) => s + d.amount, 0);
    expect(total).toBeCloseTo(66.67, 2);
  });

  it("keeps pairwise debts in a 3-person cycle (no multi-party elimination)", () => {
    // Engine nets within pairs only (documented behavior): A<->B, B<->C,
    // C<->A each net to 30. Full cycle elimination would change production
    // semantics and needs an explicit migration plan.
    const txs = [
      tx({ id: "t1", paid_by: USER_A, splits: [{ profile_id: USER_A, amount: 30 }, { profile_id: USER_B, amount: 30, id: "a1" }] }),
      tx({ id: "t2", paid_by: USER_B, splits: [{ profile_id: USER_B, amount: 30 }, { profile_id: USER_C, amount: 30, id: "b1" }] }),
      tx({ id: "t3", paid_by: USER_C, splits: [{ profile_id: USER_C, amount: 30 }, { profile_id: USER_A, amount: 30, id: "c1" }] }),
    ];
    const debts = FinancialEngine.calculateDebts(txs, trio, []);
    expect(debts).toHaveLength(3);
    expect(debts.reduce((s, d) => s + d.amount, 0)).toBe(90);
  });

  it("zero-sum invariant: personal net positions sum to zero", () => {
    const txs = [
      tx({ id: "t1", amount: 120, paid_by: USER_A, splits: [{ profile_id: USER_A, amount: 40 }, { profile_id: USER_B, amount: 40, id: "a1" }, { profile_id: USER_C, amount: 40, id: "a2" }] }),
      tx({ id: "t2", amount: 60, paid_by: USER_B, splits: [{ profile_id: USER_B, amount: 30 }, { profile_id: USER_C, amount: 30, id: "b1" }] }),
    ];
    const nets = [USER_A, USER_B, USER_C].map(
      (u) => FinancialEngine.calculatePersonalSummary(txs, [], u).netPosition,
    );
    expect(nets.reduce((s, n) => s + n, 0)).toBeCloseTo(0, 2);
  });

  it("partial settlement then re-settlement converges to zero outstanding", () => {
    const t = tx({
      paid_by: USER_A,
      splits: [
        { profile_id: USER_A, amount: 50 },
        { profile_id: USER_B, amount: 50, id: "split-b" },
      ],
    });
    const partial = [{ split_id: "split-b", status: "confirmed", amount: 20 }] as Settlement[];
    expect(FinancialEngine.getConstituentSplits([t], partial, USER_B, USER_A)[0].outstanding).toBe(30);
    const full = [
      ...partial,
      { split_id: "split-b", status: "confirmed", amount: 30 },
    ] as Settlement[];
    expect(FinancialEngine.getConstituentSplits([t], full, USER_B, USER_A)).toHaveLength(0);
  });
});

describe("calculatePersonalSummary", () => {
  it("derives paid/for/owed/owe consistently with the debt engine", () => {
    const txs = [
      tx({
        id: "t1",
        amount: 100,
        paid_by: USER_A,
        splits: [
          { profile_id: USER_A, amount: 50 },
          { profile_id: USER_B, amount: 50, id: "s-b" },
        ],
      }),
      tx({
        id: "t2",
        amount: 60,
        paid_by: USER_B,
        splits: [
          { profile_id: USER_B, amount: 30 },
          { profile_id: USER_A, amount: 30, id: "s-a" },
        ],
      }),
    ];
    const a = FinancialEngine.calculatePersonalSummary(txs, [], USER_A);
    expect(a.paidByMe).toBe(100);
    expect(a.forMe).toBe(80);
    expect(a.owedToMe).toBe(50);
    expect(a.iOwe).toBe(30);
    expect(a.netPosition).toBe(20);
  });

  it("excludes personal-scope transactions", () => {
    const txs = [tx({ type: "expense", amount: 500, scope: "personal", paid_by: USER_A, splits: [] })];
    const a = FinancialEngine.calculatePersonalSummary(txs, [], USER_A);
    expect(a).toEqual({ paidByMe: 0, forMe: 0, owedToMe: 0, iOwe: 0, netPosition: 0 });
  });
});

describe("calculateVentureSummary", () => {
  it("sums funding/income/expenses and keeps transfers position-neutral", () => {
    const txs = [
      tx({ type: "funding", amount: 1000, paid_by: USER_A }),
      tx({ type: "income", amount: 400 }),
      tx({ type: "expense", amount: 250 }),
      tx({ type: "transfer", amount: 100 }),
    ];
    const v = FinancialEngine.calculateVentureSummary(txs);
    expect(v).toEqual({ funding: 1000, income: 400, expenses: 250, transfers: 100, venturePosition: 1150 });
  });

  it("agrees with calculateMetrics on shared fields", () => {
    const txs = [
      tx({ type: "funding", amount: 1000, paid_by: USER_A }),
      tx({ type: "income", amount: 400 }),
      tx({ type: "expense", amount: 250 }),
    ];
    const m = FinancialEngine.calculateMetrics(txs, USER_A, []);
    const v = FinancialEngine.calculateVentureSummary(txs);
    expect(v.funding).toBe(m.totalFunding);
    expect(v.income).toBe(m.totalIncome);
    expect(v.expenses).toBe(m.totalExpense);
    expect(v.venturePosition).toBe(m.availableCash);
  });
});

describe("calculateProjectSummary", () => {
  it("isolates one project's finances and outstanding", () => {
    const P1 = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
    const P2 = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
    const txs = [
      tx({ id: "t1", project_id: P1, type: "expense", amount: 100, paid_by: USER_A, splits: [{ profile_id: USER_A, amount: 50 }, { profile_id: USER_B, amount: 50, id: "p1-b" }] }),
      tx({ id: "t2", project_id: P1, type: "income", amount: 300 }),
      tx({ id: "t3", project_id: P2, type: "expense", amount: 999, paid_by: USER_A, splits: [] }),
    ];
    const s = FinancialEngine.calculateProjectSummary(txs, [], P1);
    expect(s.expenses).toBe(100);
    expect(s.income).toBe(300);
    expect(s.position).toBe(200);
    expect(s.outstanding).toBe(50);
    expect(s.contributorIds).toContain(USER_A);
    expect(s.contributorIds).toContain(USER_B);
  });
});
