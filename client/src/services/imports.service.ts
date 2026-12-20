import { apiClient, unwrapApiResponse } from "@/lib/api";
import type {
  ApiResponse,
  ImportColumnMapping,
  ImportDetail,
  ImportListResult,
  UpdateImportRowInput,
} from "@/types";

/** Statement import endpoints (CSV & PDF upload, mapping, row review, confirm). */

export async function uploadCsvImportRequest(params: {
  file: File;
  workspaceId?: string;
  mapping?: ImportColumnMapping;
}): Promise<ImportDetail> {
  const formData = new FormData();
  formData.append("file", params.file);
  if (params.workspaceId) formData.append("workspaceId", params.workspaceId);
  if (params.mapping) formData.append("mapping", JSON.stringify(params.mapping));

  const response = await apiClient.post<ApiResponse<{ import: ImportDetail }>>(
    "/imports/csv",
    formData,
    { timeout: 30_000 },
  );
  return unwrapApiResponse(response.data).import;
}

export async function uploadPdfImportRequest(params: {
  file: File;
  workspaceId?: string;
}): Promise<ImportDetail> {
  const formData = new FormData();
  formData.append("file", params.file);
  if (params.workspaceId) formData.append("workspaceId", params.workspaceId);

  const response = await apiClient.post<ApiResponse<{ import: ImportDetail }>>(
    "/imports/pdf",
    formData,
    { timeout: 45_000 },
  );
  return unwrapApiResponse(response.data).import;
}

export async function listImportsRequest(params: {
  workspaceId?: string;
  page?: number;
  limit?: number;
} = {}): Promise<ImportListResult> {
  const clean: Record<string, string | number> = {};
  if (params.workspaceId) clean.workspaceId = params.workspaceId;
  if (params.page !== undefined) clean.page = params.page;
  if (params.limit !== undefined) clean.limit = params.limit;

  const response = await apiClient.get<ApiResponse<ImportListResult>>("/imports", {
    params: clean,
  });
  return unwrapApiResponse(response.data);
}

export async function getImportRequest(importId: string): Promise<ImportDetail> {
  const response = await apiClient.get<ApiResponse<{ import: ImportDetail }>>(
    `/imports/${importId}`,
  );
  return unwrapApiResponse(response.data).import;
}

export async function applyImportMappingRequest(
  importId: string,
  mapping: ImportColumnMapping,
): Promise<ImportDetail> {
  const response = await apiClient.post<ApiResponse<{ import: ImportDetail }>>(
    `/imports/${importId}/mapping`,
    mapping,
  );
  return unwrapApiResponse(response.data).import;
}

export async function updateImportRowRequest(
  importId: string,
  rowId: string,
  input: UpdateImportRowInput,
): Promise<ImportDetail> {
  const response = await apiClient.patch<ApiResponse<{ import: ImportDetail }>>(
    `/imports/${importId}/rows/${rowId}`,
    input,
  );
  return unwrapApiResponse(response.data).import;
}

export async function confirmImportRequest(
  importId: string,
  rowIds?: string[],
): Promise<ImportDetail> {
  const response = await apiClient.post<ApiResponse<{ import: ImportDetail }>>(
    `/imports/${importId}/confirm`,
    rowIds ? { rowIds } : {},
    { timeout: 30_000 },
  );
  return unwrapApiResponse(response.data).import;
}

export async function cancelImportRequest(importId: string): Promise<ImportDetail> {
  const response = await apiClient.post<ApiResponse<{ import: ImportDetail }>>(
    `/imports/${importId}/cancel`,
  );
  return unwrapApiResponse(response.data).import;
}
