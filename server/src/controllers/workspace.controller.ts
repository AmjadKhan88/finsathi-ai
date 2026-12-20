import type { Request, Response } from 'express';
import {
  createWorkspace,
  getWorkspace,
  listWorkspaces,
  updateWorkspace,
} from '../services/workspace.service';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import type {
  CreateWorkspaceInput,
  UpdateWorkspaceInput,
  WorkspaceIdParams,
} from '../validators/workspace.validators';

function getAuthenticatedUserId(req: Request): string {
  const userId = req.auth?.userId;
  if (!userId) {
    throw AppError.unauthorized('Authentication is required.');
  }
  return userId;
}

/** GET /api/workspaces — workspaces owned by the caller. */
export const list = asyncHandler(async (req: Request, res: Response) => {
  const items = await listWorkspaces(getAuthenticatedUserId(req));
  sendSuccess(res, { items });
});

/** POST /api/workspaces — creates a business workspace (or the first personal one). */
export const create = asyncHandler(async (req: Request, res: Response) => {
  const workspace = await createWorkspace(
    getAuthenticatedUserId(req),
    req.body as CreateWorkspaceInput,
  );
  sendSuccess(res, { workspace }, 201);
});

/** GET /api/workspaces/:id — one workspace owned by the caller. */
export const getById = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params as WorkspaceIdParams;
  const workspace = await getWorkspace(getAuthenticatedUserId(req), id);
  sendSuccess(res, { workspace });
});

/** PUT /api/workspaces/:id — renames or changes the type of an owned workspace. */
export const update = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params as WorkspaceIdParams;
  const workspace = await updateWorkspace(
    getAuthenticatedUserId(req),
    id,
    req.body as UpdateWorkspaceInput,
  );
  sendSuccess(res, { workspace });
});
