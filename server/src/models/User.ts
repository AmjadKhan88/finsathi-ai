import { Schema, type HydratedDocument } from 'mongoose';
import { defineModel } from './defineModel';

/**
 * User account. Emails are stored trimmed and lowercase. Password hashes use
 * bcrypt and are excluded from queries by default (`select: false`) and removed
 * from every JSON/object serialization as a second layer of defence.
 */
export interface UserAttributes {
  name: string;
  email: string;
  passwordHash: string;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDocument = HydratedDocument<UserAttributes>;

const userSchema = new Schema<UserAttributes>(
  {
    name: {
      type: String,
      required: [true, 'Name is required.'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters.'],
      maxlength: [80, 'Name must be at most 80 characters.'],
    },
    email: {
      type: String,
      required: [true, 'Email is required.'],
      trim: true,
      lowercase: true,
      maxlength: [254, 'Email must be at most 254 characters.'],
    },
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required.'],
      select: false,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        delete (ret as { passwordHash?: unknown }).passwordHash;
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret) {
        delete (ret as { passwordHash?: unknown }).passwordHash;
        return ret;
      },
    },
  },
);

// One account per email address (case-insensitive because emails are lowercased).
userSchema.index({ email: 1 }, { unique: true });

export const User = defineModel<UserAttributes>('User', userSchema);
