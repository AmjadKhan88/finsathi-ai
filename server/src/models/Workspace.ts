import { Schema, type HydratedDocument, type Types } from 'mongoose';
import { defineModel } from './defineModel';

export const WORKSPACE_TYPES = ['personal', 'business'] as const;
export type WorkspaceType = (typeof WORKSPACE_TYPES)[number];

export const WORKSPACE_CURRENCIES = ['PKR'] as const;
export type WorkspaceCurrency = (typeof WORKSPACE_CURRENCIES)[number];

/**
 * A financial ledger owned by exactly one user. Every new user receives a
 * `personal` workspace automatically; users may additionally create `business`
 * workspaces. All amounts inside a workspace are in PKR.
 */
export interface WorkspaceAttributes {
  ownerId: Types.ObjectId;
  name: string;
  type: WorkspaceType;
  currency: WorkspaceCurrency;
  createdAt: Date;
  updatedAt: Date;
}

export type WorkspaceDocument = HydratedDocument<WorkspaceAttributes>;

const workspaceSchema = new Schema<WorkspaceAttributes>(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Workspace owner is required.'],
    },
    name: {
      type: String,
      required: [true, 'Workspace name is required.'],
      trim: true,
      minlength: [2, 'Workspace name must be at least 2 characters.'],
      maxlength: [80, 'Workspace name must be at most 80 characters.'],
    },
    type: {
      type: String,
      enum: [...WORKSPACE_TYPES],
      required: true,
      default: 'personal',
    },
    currency: {
      type: String,
      enum: [...WORKSPACE_CURRENCIES],
      required: true,
      default: 'PKR',
    },
  },
  { timestamps: true, versionKey: false },
);

// Fast "list my workspaces, oldest first" and ownership lookups.
workspaceSchema.index({ ownerId: 1, createdAt: 1 });
// A user has at most one personal workspace; business workspaces are unlimited.
workspaceSchema.index(
  { ownerId: 1, type: 1 },
  { unique: true, partialFilterExpression: { type: 'personal' } },
);

export const Workspace = defineModel<WorkspaceAttributes>('Workspace', workspaceSchema);
