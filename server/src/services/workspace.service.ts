import mongoose from 'mongoose';
import { Workspace, type WorkspaceDocument } from '../models/Workspace';
import {
  serializeWorkspace,
  type SerializedWorkspace,
} from '../utils/serializers';
import { AppError } from '../utils/AppError';
import type {
  CreateWorkspaceInput,
  UpdateWorkspaceInput,
} from '../validators/workspace.validators';

const WORKSPACE_NOT_FOUND_MESSAGE = 'Workspace not found.';
const PERSONAL_WORKSPACE_EXISTS_MESSAGE = 'You already have a personal workspace.';

/**
 * Looks up a workspace owned by the caller. A workspace that does not exist and
 * a workspace owned by someone else both produce the same 404, so IDs cannot
 * be probed to discover other users' data.
 */
async function findOwnedWorkspace(
  userId: string,
  workspaceId: string,
): Promise<WorkspaceDocument> {
  if (!mongoose.isValidObjectId(workspaceId)) {
    throw AppError.notFound(WORKSPACE_NOT_FOUND_MESSAGE);
  }

  const workspace = await Workspace.findOne({ _id: workspaceId, ownerId: userId });
  if (!workspace) {
    throw AppError.notFound(WORKSPACE_NOT_FOUND_MESSAGE);
  }
  return workspace;
}

async function hasPersonalWorkspace(userId: string, excludeId?: string): Promise<boolean> {
  const filter: Record<string, unknown> = { ownerId: userId, type: 'personal' };
  if (excludeId) filter._id = { $ne: excludeId };
  return Boolean(await Workspace.exists(filter));
}

function rethrowDuplicatePersonal(error: unknown): never {
  if (typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 11000) {
    throw AppError.conflict(PERSONAL_WORKSPACE_EXISTS_MESSAGE);
  }
  throw error;
}

/**
 * Loads a workspace owned by the caller. Missing and foreign workspaces are
 * indistinguishable (both 404). Also used by transaction and finance modules
 * to resolve the workspace a request targets.
 */
export async function getOwnedWorkspace(
  userId: string,
  workspaceId: string,
): Promise<WorkspaceDocument> {
  return findOwnedWorkspace(userId, workspaceId);
}

/** Loads the caller's default workspace (Personal, or the oldest one). */
export async function getDefaultWorkspace(userId: string): Promise<WorkspaceDocument> {
  const workspace =
    (await Workspace.findOne({ ownerId: userId, type: 'personal' }).sort({ createdAt: 1, _id: 1 })) ??
    (await Workspace.findOne({ ownerId: userId }).sort({ createdAt: 1, _id: 1 }));

  if (!workspace) {
    throw AppError.notFound(WORKSPACE_NOT_FOUND_MESSAGE);
  }
  return workspace;
}

/**
 * Resolves the workspace selected by the caller: an explicit `workspaceId`
 * must belong to them (otherwise 404); when omitted, the default workspace is
 * used. Every transaction and finance query is scoped to the returned id.
 */
export async function resolveWorkspaceForUser(
  userId: string,
  workspaceId?: string | null,
): Promise<WorkspaceDocument> {
  if (workspaceId) return findOwnedWorkspace(userId, workspaceId);
  return getDefaultWorkspace(userId);
}

/** All workspaces owned by the caller, oldest first (Personal is created first). */
export async function listWorkspaces(userId: string): Promise<SerializedWorkspace[]> {
  const workspaces = await Workspace.find({ ownerId: userId }).sort({ createdAt: 1, _id: 1 });
  return workspaces.map(serializeWorkspace);
}

/** Returns one workspace owned by the caller or throws 404. */
export async function getWorkspace(
  userId: string,
  workspaceId: string,
): Promise<SerializedWorkspace> {
  const workspace = await findOwnedWorkspace(userId, workspaceId);
  return serializeWorkspace(workspace);
}

/**
 * Creates a workspace owned by the caller. Multiple business workspaces are
 * allowed; a user may only ever have one personal workspace (created
 * automatically at registration).
 */
export async function createWorkspace(
  userId: string,
  input: CreateWorkspaceInput,
): Promise<SerializedWorkspace> {
  if (input.type === 'personal' && (await hasPersonalWorkspace(userId))) {
    throw AppError.conflict(PERSONAL_WORKSPACE_EXISTS_MESSAGE);
  }

  try {
    const workspace = await Workspace.create({
      ownerId: userId,
      name: input.name,
      type: input.type,
      currency: 'PKR',
    });
    return serializeWorkspace(workspace);
  } catch (error) {
    rethrowDuplicatePersonal(error);
  }
}

/** Updates a workspace owned by the caller. Currency is always PKR and immutable. */
export async function updateWorkspace(
  userId: string,
  workspaceId: string,
  input: UpdateWorkspaceInput,
): Promise<SerializedWorkspace> {
  const workspace = await findOwnedWorkspace(userId, workspaceId);

  if (
    input.type === 'personal' &&
    workspace.type !== 'personal' &&
    (await hasPersonalWorkspace(userId, workspaceId))
  ) {
    throw AppError.conflict(PERSONAL_WORKSPACE_EXISTS_MESSAGE);
  }

  if (input.name !== undefined) workspace.name = input.name;
  if (input.type !== undefined) workspace.type = input.type;

  try {
    await workspace.save();
  } catch (error) {
    rethrowDuplicatePersonal(error);
  }
  return serializeWorkspace(workspace);
}
