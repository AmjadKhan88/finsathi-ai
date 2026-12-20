import type { Content } from '@google/genai';
import { AIConversation, MAX_CONVERSATION_MESSAGES, MAX_MESSAGE_CONTENT_LENGTH } from '../../models/AIConversation';
import { AppError } from '../../utils/AppError';
import { todayKarachi } from '../../utils/dates';
import { getOwnedWorkspace } from '../workspace.service';
import { executeFinancialTool, toolDeclarations } from './financialTools';
import { generateGeminiTurn, type GeminiGenerate } from './geminiClient';

const MAX_TOOL_CALLS = 6;
const MAX_ROUNDS = 4;

export interface ToolActivity {
  name: string;
  success: boolean;
  data?: unknown;
}

export interface ChatInput {
  workspaceId: string;
  message: string;
  conversationId?: string;
}

export async function runFinancialAgent(
  userId: string, input: ChatInput, generate: GeminiGenerate = generateGeminiTurn,
) {
  const workspace = await getOwnedWorkspace(userId, input.workspaceId);
  const workspaceId = String(workspace._id);
  const conversation = input.conversationId
    ? await AIConversation.findOne({ _id: input.conversationId, userId, workspaceId })
    : null;
  if (input.conversationId && !conversation) throw AppError.notFound('Conversation not found.');

  const contents: Content[] = (conversation?.messages ?? []).slice(-20).map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }],
  }));
  contents.push({ role: 'user', parts: [{ text: [
    'Workspace ID: ' + workspaceId,
    'Current date in Pakistan: ' + todayKarachi(),
    'User message: ' + input.message,
  ].join('\n') }] });

  const activity: ToolActivity[] = [];
  const declarations = toolDeclarations();
  const signal = AbortSignal.timeout(60_000);
  let message = '';
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const turn = await generate(contents, declarations, signal, round === 0);
    if (!turn.calls.length) {
      if (!activity.some(a => a.success)) {
        throw AppError.serviceUnavailable('Financial data could not be retrieved. Please try again.', 'AI_UNAVAILABLE');
      }
      message = turn.text.slice(0, MAX_MESSAGE_CONTENT_LENGTH);
      break;
    }
    if (activity.length + turn.calls.length > MAX_TOOL_CALLS) {
      throw AppError.serviceUnavailable('The assistant reached its tool limit. Try a more specific question.', 'AI_UNAVAILABLE');
    }
    contents.push({ ...turn.content, role: 'model' });
    const parts: NonNullable<Content['parts']> = [];
    for (const call of turn.calls) {
      let result: unknown;
      try {
        result = await executeFinancialTool(call.name, call.args, { userId, workspaceId });
        activity.push({ name: call.name, success: true, data: result });
      } catch {
        activity.push({ name: call.name, success: false });
        result = { error: 'The requested tool could not complete. Check its arguments or explain that data is unavailable.' };
      }
      parts.push({ functionResponse: {
        name: call.name, ...(call.id ? { id: call.id } : {}), response: { result },
      } });
    }
    contents.push({ role: 'user', parts });
  }
  if (!message) throw AppError.serviceUnavailable('The assistant could not finish the response. Please try again.', 'AI_UNAVAILABLE');

  const now = new Date();
  const messages = [
    { role: 'user' as const, content: input.message, createdAt: now },
    { role: 'assistant' as const, content: message, createdAt: now, tools: activity },
  ];
  let conversationId: string;
  if (conversation) {
    await AIConversation.updateOne({ _id: conversation._id, userId, workspaceId }, {
      $push: { messages: { $each: messages, $slice: -MAX_CONVERSATION_MESSAGES } },
    });
    conversationId = String(conversation._id);
  } else {
    const created = await AIConversation.create({ userId, workspaceId, messages });
    conversationId = String(created._id);
  }
  return { conversationId, message, toolActivity: activity,
    financialReferences: activity.filter(a => a.success).map(a => ({ tool: a.name, data: a.data })) };
}

export async function listConversations(userId: string, workspaceId: string) {
  await getOwnedWorkspace(userId, workspaceId);
  const records = await AIConversation.find({ userId, workspaceId }).sort({ updatedAt: -1 }).limit(100);
  return records.map(c => ({ id: String(c._id), title: c.messages[0]?.content.slice(0, 80) ?? 'Conversation',
    updatedAt: c.updatedAt }));
}

export async function getConversation(userId: string, workspaceId: string, id: string) {
  await getOwnedWorkspace(userId, workspaceId);
  const record = await AIConversation.findOne({ _id: id, userId, workspaceId });
  if (!record) throw AppError.notFound('Conversation not found.');
  return { id: String(record._id), messages: record.messages };
}
