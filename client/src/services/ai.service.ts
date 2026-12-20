import { apiClient, unwrapApiResponse } from "@/lib/api";
import type { ApiResponse } from "@/types/api";

export interface ToolActivity {
  name: string;
  success: boolean;
  data?: unknown;
}
export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  tools?: ToolActivity[];
}
export interface ConversationSummary {
  id: string;
  title: string;
  updatedAt: string;
}
export interface ChatResult {
  conversationId: string;
  message: string;
  toolActivity: ToolActivity[];
  financialReferences: Array<{ tool: string; data: unknown }>;
}

export async function sendChat(input: { workspaceId: string; message: string; conversationId?: string }) {
  const response = await apiClient.post<ApiResponse<ChatResult>>("/ai/chat", input, { timeout: 70_000 });
  return unwrapApiResponse(response.data);
}
export async function listConversations(workspaceId: string) {
  const response = await apiClient.get<ApiResponse<{ conversations: ConversationSummary[] }>>(
    "/ai/conversations", { params: { workspaceId } },
  );
  return unwrapApiResponse(response.data).conversations;
}
export async function getConversation(workspaceId: string, id: string) {
  const response = await apiClient.get<ApiResponse<{ id: string; messages: ChatMessage[] }>>(
    "/ai/conversations/" + id, { params: { workspaceId } },
  );
  return unwrapApiResponse(response.data);
}
