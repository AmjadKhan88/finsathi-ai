import { Schema, type HydratedDocument, type Types } from 'mongoose';
import { defineModel } from './defineModel';

export const AI_MESSAGE_ROLES = ['user', 'assistant'] as const;
export type AIMessageRole = (typeof AI_MESSAGE_ROLES)[number];

export const MAX_CONVERSATION_MESSAGES = 200;
export const MAX_MESSAGE_CONTENT_LENGTH = 20_000;

export interface AIConversationMessage {
  role: AIMessageRole;
  content: string;
  createdAt: Date;
  tools?: Array<{ name: string; success: boolean; data?: unknown }>;
}

/**
 * One AI assistant conversation, always scoped to both a user and a workspace
 * so a chat can never read or reference financial data from another ledger.
 */
export interface AIConversationAttributes {
  userId: Types.ObjectId;
  workspaceId: Types.ObjectId;
  messages: AIConversationMessage[];
  createdAt: Date;
  updatedAt: Date;
}

export type AIConversationDocument = HydratedDocument<AIConversationAttributes>;

const aiMessageSchema = new Schema<AIConversationMessage>(
  {
    role: {
      type: String,
      enum: [...AI_MESSAGE_ROLES],
      required: true,
    },
    content: {
      type: String,
      required: [true, 'Message content is required.'],
      trim: true,
      maxlength: [MAX_MESSAGE_CONTENT_LENGTH, 'Message content is too long.'],
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
    tools: { type: [Schema.Types.Mixed], default: undefined },
  },
  { _id: false },
);

const aiConversationSchema = new Schema<AIConversationAttributes>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Conversation owner is required.'],
    },
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: 'Workspace',
      required: [true, 'Workspace is required.'],
    },
    messages: {
      type: [aiMessageSchema],
      default: [],
      validate: {
        validator: (messages: AIConversationMessage[]) =>
          messages.length <= MAX_CONVERSATION_MESSAGES,
        message: `A conversation can hold at most ${MAX_CONVERSATION_MESSAGES} messages.`,
      },
    },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        delete (ret as { _id?: unknown })._id;
        return ret;
      },
    },
  },
);

// Conversations for one user + workspace, most recently active first.
aiConversationSchema.index({ userId: 1, workspaceId: 1, updatedAt: -1 });

export const AIConversation = defineModel<AIConversationAttributes>(
  'AIConversation',
  aiConversationSchema,
);
