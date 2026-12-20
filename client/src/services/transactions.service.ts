import { apiClient, unwrapApiResponse } from "@/lib/api";
import type {
  ApiResponse,
  CreateTransactionInput,
  Transaction,
  TransactionCategoryUsage,
  TransactionListParams,
  TransactionListResult,
  UpdateTransactionInput,
} from "@/types";

/** Transaction ledger endpoints (all workspace-scoped and authenticated). */

function compactParams<T extends object>(params: T): Record<string, string | number> {
  const result: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      result[key] = value as string | number;
    }
  }
  return result;
}

export async function listTransactionsRequest(
  params: TransactionListParams = {},
): Promise<TransactionListResult> {
  const response = await apiClient.get<ApiResponse<TransactionListResult>>("/transactions", {
    params: compactParams(params),
  });
  return unwrapApiResponse(response.data);
}

export async function listTransactionCategoriesRequest(
  workspaceId?: string,
): Promise<TransactionCategoryUsage[]> {
  const response = await apiClient.get<ApiResponse<{ items: TransactionCategoryUsage[] }>>(
    "/transactions/categories",
    { params: compactParams({ workspaceId }) },
  );
  return unwrapApiResponse(response.data).items;
}

export async function getTransactionRequest(id: string): Promise<Transaction> {
  const response = await apiClient.get<ApiResponse<{ transaction: Transaction }>>(
    `/transactions/${id}`,
  );
  return unwrapApiResponse(response.data).transaction;
}

export async function createTransactionRequest(input: CreateTransactionInput): Promise<Transaction> {
  const response = await apiClient.post<ApiResponse<{ transaction: Transaction }>>(
    "/transactions",
    input,
  );
  return unwrapApiResponse(response.data).transaction;
}

export async function updateTransactionRequest(
  id: string,
  input: UpdateTransactionInput,
): Promise<Transaction> {
  const response = await apiClient.put<ApiResponse<{ transaction: Transaction }>>(
    `/transactions/${id}`,
    input,
  );
  return unwrapApiResponse(response.data).transaction;
}

export async function deleteTransactionRequest(id: string): Promise<void> {
  await apiClient.delete(`/transactions/${id}`);
}
