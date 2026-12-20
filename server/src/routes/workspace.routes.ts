import { Router } from 'express';
import { create, getById, list, update } from '../controllers/workspace.controller';
import { requireAuth } from '../middleware/requireAuth';
import { requireDatabase } from '../middleware/requireDatabase';
import { validate } from '../middleware/validate';
import {
  createWorkspaceSchema,
  updateWorkspaceSchema,
  workspaceIdParamsSchema,
} from '../validators/workspace.validators';

/**
 * Workspace routes mounted at `/api/workspaces`.
 * Every route requires both a connected database and a valid access token;
 * ownership is enforced in the service layer (404 for other users' workspaces).
 */
export const workspaceRouter = Router();

workspaceRouter.use(requireDatabase, requireAuth);

workspaceRouter.get('/', list);
workspaceRouter.post('/', validate({ body: createWorkspaceSchema }), create);
workspaceRouter.get('/:id', validate({ params: workspaceIdParamsSchema }), getById);
workspaceRouter.put(
  '/:id',
  validate({ params: workspaceIdParamsSchema, body: updateWorkspaceSchema }),
  update,
);
