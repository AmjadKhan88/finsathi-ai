import { z } from 'zod';
import { WORKSPACE_TYPES } from '../models/Workspace';

/** 24-hex MongoDB ObjectId as a string. */
export const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier format.');

export const workspaceIdParamsSchema = z.object({ id: objectIdSchema });

const workspaceNameSchema = z
  .string()
  .trim()
  .min(2, 'Workspace name must be at least 2 characters.')
  .max(80, 'Workspace name must be at most 80 characters.');

const workspaceTypeSchema = z.enum(WORKSPACE_TYPES, {
  error: 'Type must be either "personal" or "business".',
});

export const createWorkspaceSchema = z
  .object({
    name: workspaceNameSchema,
    // Business workspaces are the common case for creating a new workspace;
    // a second personal workspace is rejected by the service with 409.
    type: workspaceTypeSchema.default('business'),
  })
  .strict();

export const updateWorkspaceSchema = z
  .object({
    name: workspaceNameSchema.optional(),
    type: workspaceTypeSchema.optional(),
  })
  .strict()
  .refine((value) => value.name !== undefined || value.type !== undefined, {
    message: 'Provide at least one field to update: name or type.',
  });

export type WorkspaceIdParams = z.infer<typeof workspaceIdParamsSchema>;
export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>;
