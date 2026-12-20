import { apiClient, unwrapApiResponse } from "@/lib/api";
import type {
  ApiResponse,
  AuthSessionPayload,
  User,
  Workspace,
  WorkspaceType,
} from "@/types";

/**
 * Auth + workspace endpoints. Access tokens are managed by `lib/api.ts`;
 * services only unwrap the standard response envelope.
 *
 * Login/register/refresh/logout are marked `skipAuth` because they either
 * start or end the session and must never trigger the refresh-and-retry flow.
 */

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface CreateWorkspaceInput {
  name: string;
  type?: WorkspaceType;
}

export async function loginRequest(input: LoginInput): Promise<AuthSessionPayload> {
  const response = await apiClient.post<ApiResponse<AuthSessionPayload>>("/auth/login", input, {
    skipAuth: true,
  });
  return unwrapApiResponse(response.data);
}

export async function registerRequest(input: RegisterInput): Promise<AuthSessionPayload> {
  const response = await apiClient.post<ApiResponse<AuthSessionPayload>>("/auth/register", input, {
    skipAuth: true,
  });
  return unwrapApiResponse(response.data);
}

/** Ends the server session (revokes the refresh-token family and clears the cookie). */
export async function logoutRequest(): Promise<void> {
  await apiClient.post("/auth/logout", undefined, { skipAuth: true });
}

export async function fetchMe(): Promise<User> {
  const response = await apiClient.get<ApiResponse<{ user: User }>>("/auth/me");
  return unwrapApiResponse(response.data).user;
}

export async function listWorkspacesRequest(): Promise<Workspace[]> {
  const response = await apiClient.get<ApiResponse<{ items: Workspace[] }>>("/workspaces");
  return unwrapApiResponse(response.data).items;
}

export async function createWorkspaceRequest(input: CreateWorkspaceInput): Promise<Workspace> {
  const response = await apiClient.post<ApiResponse<{ workspace: Workspace }>>(
    "/workspaces",
    input,
  );
  return unwrapApiResponse(response.data).workspace;
}
