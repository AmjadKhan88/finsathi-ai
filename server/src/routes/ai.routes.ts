import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/requireAuth';
import { requireDatabase } from '../middleware/requireDatabase';
import { validate } from '../middleware/validate';
import { getConversation, listConversations, runFinancialAgent } from '../services/ai/agent.service';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/AppError';

const id = z.string().regex(/^[a-f\d]{24}$/i);
const chatBody = z.object({
  workspaceId: id, conversationId: id.optional(), message: z.string().trim().min(1).max(4000),
}).strict();
const workspaceQuery = z.object({ workspaceId: id }).strict();
const conversationParams = z.object({ id });

export const aiRouter = Router();
aiRouter.use(requireDatabase, requireAuth);
aiRouter.post('/chat', validate({ body: chatBody }), asyncHandler(async (req, res) => {
  if (!req.auth?.userId) throw AppError.unauthorized();
  sendSuccess(res, await runFinancialAgent(req.auth.userId, req.body as z.infer<typeof chatBody>));
}));
aiRouter.get('/conversations', validate({ query: workspaceQuery }), asyncHandler(async (req, res) => {
  if (!req.auth?.userId) throw AppError.unauthorized();
  const { workspaceId } = req.query as unknown as z.infer<typeof workspaceQuery>;
  sendSuccess(res, { conversations: await listConversations(req.auth.userId, workspaceId) });
}));
aiRouter.get('/conversations/:id', validate({ query: workspaceQuery, params: conversationParams }),
  asyncHandler(async (req, res) => {
    if (!req.auth?.userId) throw AppError.unauthorized();
    const { workspaceId } = req.query as unknown as z.infer<typeof workspaceQuery>;
    sendSuccess(res, await getConversation(req.auth.userId, workspaceId, String(req.params.id)));
  }));
