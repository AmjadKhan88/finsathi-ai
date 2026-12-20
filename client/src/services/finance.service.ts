import { apiClient, unwrapApiResponse } from "@/lib/api";
import type {
  ApiResponse,
  CategoryBreakdown,
  FinanceQuery,
  FinancialSummary,
  MonthlyComparisonPoint,
  MonthlyAmount,
  TransactionType,
} from "@/types";

/**
 * Backend-calculated financial figures. The client never computes totals,
 * balances, savings rates, or category shares itself — it only displays what
 * these endpoints return (integer paisa + percentages).
 */

function compactQuery(query: FinanceQuery): Record<string, string> {
  const result: Record<string, string> = {};
  if (query.workspaceId) result.workspaceId = query.workspaceId;
  if (query.from) result.from = query.from;
  if (query.to) result.to = query.to;
  return result;
}

export async function fetchFinancialSummary(query: FinanceQuery = {}): Promise<FinancialSummary> {
  const response = await apiClient.get<ApiResponse<{ summary: FinancialSummary }>>(
    "/finance/summary",
    { params: compactQuery(query) },
  );
  return unwrapApiResponse(response.data).summary;
}

export async function fetchMonthlyComparison(
  query: FinanceQuery = {},
): Promise<MonthlyComparisonPoint[]> {
  const response = await apiClient.get<ApiResponse<{ items: MonthlyComparisonPoint[] }>>(
    "/finance/monthly-comparison",
    { params: compactQuery(query) },
  );
  return unwrapApiResponse(response.data).items;
}

export async function fetchMonthlyIncome(query: FinanceQuery = {}): Promise<MonthlyAmount[]> {
  const response = await apiClient.get<ApiResponse<{ items: MonthlyAmount[] }>>(
    "/finance/monthly-income",
    { params: compactQuery(query) },
  );
  return unwrapApiResponse(response.data).items;
}

export async function fetchMonthlyExpenses(query: FinanceQuery = {}): Promise<MonthlyAmount[]> {
  const response = await apiClient.get<ApiResponse<{ items: MonthlyAmount[] }>>(
    "/finance/monthly-expenses",
    { params: compactQuery(query) },
  );
  return unwrapApiResponse(response.data).items;
}

export async function fetchCategoryBreakdown(
  query: FinanceQuery & { type?: TransactionType } = {},
): Promise<CategoryBreakdown> {
  const params: Record<string, string> = {
    ...compactQuery(query),
    ...(query.type ? { type: query.type } : {}),
  };
  const response = await apiClient.get<ApiResponse<{ breakdown: CategoryBreakdown }>>(
    "/finance/category-breakdown",
    { params },
  );
  return unwrapApiResponse(response.data).breakdown;
}
