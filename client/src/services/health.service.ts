import { apiClient, unwrapApiResponse } from "@/lib/api";
import type { ApiResponse, HealthData } from "@/types/api";

/** Calls `GET /api/health` and unwraps the standard response envelope. */
export async function fetchHealth(): Promise<HealthData> {
  const response = await apiClient.get<ApiResponse<HealthData>>("/health", {
    // Health checks should reflect the live state, never a cached response.
    headers: { "Cache-Control": "no-cache" },
  });
  return unwrapApiResponse(response.data);
}
