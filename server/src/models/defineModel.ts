import mongoose, { type Model, type Schema } from 'mongoose';

/**
 * Returns an existing compiled model or compiles it once. This prevents
 * `OverwriteModelError` during hot reloads and in shared test workers.
 */
export function defineModel<T>(name: string, schema: Schema<T>): Model<T> {
  const existing = mongoose.models[name] as Model<T> | undefined;
  return existing ?? mongoose.model<T>(name, schema);
}
