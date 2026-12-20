/**
 * Fictional preview data for pages that are still preview-only (budgets and
 * business overview).
 *
 * Every value below is invented and exists only to demonstrate layout before
 * the real data features are built. Amounts are integer minor units (paisa),
 * mirroring the backend contract. Nothing here is calculated, persisted, or
 * sent to the API, and it is always labelled as sample data in the UI.
 */

export const DEMO_NOTICE =
  "Fictional sample data for layout preview only. Your real figures will be calculated by the FinSathi backend.";

export interface DemoBudget {
  id: string;
  name: string;
  spentMinor: number;
  limitMinor: number;
  /** Pre-computed sample percentage (backend will own real calculations). */
  usedPct: number;
  color: string;
}

export const demoMonthlySummary = {
  monthLabel: "December 2026",
  incomeMinor: 31_200_000,
  spendingMinor: 12_670_000,
  netMinor: 18_530_000,
  savingsRatePct: 59,
  budgetUsedPct: 79,
  budgetLimitMinor: 16_000_000,
  budgetSpentMinor: 12_670_000,
  budgetRemainingMinor: 3_330_000,
} as const;

export const demoBudgets: DemoBudget[] = [
  {
    id: "rent-bills",
    name: "Rent & bills",
    spentMinor: 4_500_000,
    limitMinor: 4_500_000,
    usedPct: 100,
    color: "#059669",
  },
  {
    id: "groceries",
    name: "Groceries",
    spentMinor: 3_850_000,
    limitMinor: 5_500_000,
    usedPct: 70,
    color: "#0d9488",
  },
  {
    id: "utilities",
    name: "Utilities",
    spentMinor: 1_600_000,
    limitMinor: 2_500_000,
    usedPct: 64,
    color: "#0284c7",
  },
  {
    id: "transport",
    name: "Transport",
    spentMinor: 1_480_000,
    limitMinor: 2_000_000,
    usedPct: 74,
    color: "#d97706",
  },
  {
    id: "dining",
    name: "Dining out",
    spentMinor: 1_240_000,
    limitMinor: 1_500_000,
    usedPct: 83,
    color: "#e11d48",
  },
];

export interface DemoBusinessExpense {
  category: string;
  amountMinor: number;
  /** Pre-computed sample share of total expenses. */
  sharePct: number;
  color: string;
}

export const demoBusinessSummary = {
  monthLabel: "December 2026",
  revenueMinor: 84_500_000,
  expensesMinor: 61_240_000,
  netProfitMinor: 23_260_000,
  marginPct: 27.5,
} as const;

export const demoBusinessExpenses: DemoBusinessExpense[] = [
  { category: "Inventory purchases", amountMinor: 25_720_800, sharePct: 42, color: "#059669" },
  { category: "Salaries", amountMinor: 14_697_600, sharePct: 24, color: "#0d9488" },
  { category: "Shop rent", amountMinor: 11_023_200, sharePct: 18, color: "#0284c7" },
  { category: "Marketing", amountMinor: 5_511_600, sharePct: 9, color: "#d97706" },
  { category: "Other", amountMinor: 4_286_800, sharePct: 7, color: "#e11d48" },
];
