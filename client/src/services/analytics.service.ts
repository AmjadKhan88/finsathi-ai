import { apiClient, unwrapApiResponse } from "@/lib/api";
import type { ApiResponse, CategoryBreakdown, FinancialSummary, MonthlyComparisonPoint } from "@/types";

export interface BudgetProgress {
  id: string; category: string; month: string; limitMinor: number; spentMinor: number;
  remainingMinor: number; usedPct: number; status: "normal" | "approaching" | "exceeded";
  previousSpentMinor: number; previousLimitMinor: number | null;
}
export interface MonthlyReport {
  workspaceId: string; workspaceName: string; workspaceType: "personal" | "business"; month: string;
  summary: FinancialSummary; breakdown: CategoryBreakdown; revenueBreakdown: CategoryBreakdown; comparison: MonthlyComparisonPoint[];
  budgets: BudgetProgress[]; insights: Array<{ kind: string; message: string }>;
}
export interface Invoice {
  id: string; direction: "receivable" | "payable"; counterparty: string; number: string;
  issuedDate: string; dueDate: string; category: string; totalMinor: number; paidMinor: number;
  remainingMinor: number; status: string; payments: Array<{ id: string; amountMinor: number; date: string }>;
}
async function get<T>(path: string, params: Record<string, string>) {
  const response = await apiClient.get<ApiResponse<T>>(path, { params });
  return unwrapApiResponse(response.data);
}
async function post<T>(path: string, body: object) {
  const response = await apiClient.post<ApiResponse<T>>(path, body);
  return unwrapApiResponse(response.data);
}
export const fetchReport = (workspaceId: string, month: string) => get<MonthlyReport>("/analytics/report", { workspaceId, month });
export async function fetchInsightCommentary(workspaceId: string, month: string) {
  const response = await apiClient.post<ApiResponse<{ commentary: Array<{ insightIndex: number; explanation: string }> }>>(
    "/analytics/insights", { workspaceId, month }, { timeout: 35000 },
  );
  return unwrapApiResponse(response.data);
}
export const fetchBudgets = (workspaceId: string, month: string) => get<{ budgets: BudgetProgress[] }>("/analytics/budgets", { workspaceId, month });
export const createBudget = (input: { workspaceId: string; category: string; month: string; amount: string }) =>
  post<{ budgets: BudgetProgress[] }>("/analytics/budgets", input);
export async function updateBudget(id: string, workspaceId: string, amount: string) {
  const response = await apiClient.patch<ApiResponse<{ budgets: BudgetProgress[] }>>("/analytics/budgets/" + id, { workspaceId, amount });
  return unwrapApiResponse(response.data);
}
export const fetchInvoices = (workspaceId: string) => get<{ invoices: Invoice[]; receivableMinor: number; payableMinor: number }>("/analytics/invoices", { workspaceId });
export const createInvoice = (input: { workspaceId: string; direction: Invoice["direction"]; counterparty: string;
  number: string; issuedDate: string; dueDate: string; category: string; amount: string }) =>
  post<{ invoice: Invoice }>("/analytics/invoices", input);
export const recordPayment = (id: string, workspaceId: string, amount: string, date: string) =>
  post<{ invoice: Invoice }>("/analytics/invoices/" + id + "/payments", { workspaceId, amount, date });
export const reversePayment = (id: string, paymentId: string, workspaceId: string) =>
  post<{ invoice: Invoice }>("/analytics/invoices/" + id + "/payments/" + paymentId + "/reverse", { workspaceId });
export async function downloadReport(workspaceId: string, month: string) {
  const response = await apiClient.get<Blob>("/analytics/report.csv", { params: { workspaceId, month }, responseType: "blob" });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = "financial-report-" + month + ".csv";
  link.click();
  URL.revokeObjectURL(url);
}
