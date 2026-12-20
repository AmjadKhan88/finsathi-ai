import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { RequestHandler } from 'express';
import multer from 'multer';
import { AppError } from '../utils/AppError';

export const CSV_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
export const PDF_MAX_BYTES = 10 * 1024 * 1024; // 10 MB

export const PRIVATE_IMPORT_TEMP_DIR = path.join(os.tmpdir(), 'finsathi-imports');

const CSV_MIME_TYPES = new Set([
  'text/csv',
  'application/csv',
  'application/vnd.ms-excel',
  'text/plain',
  'application/octet-stream',
]);

const PDF_MIME_TYPES = new Set([
  'application/pdf',
  'application/x-pdf',
  'application/octet-stream',
]);

function ensurePrivateTempDir(): string {
  fsSync.mkdirSync(PRIVATE_IMPORT_TEMP_DIR, { recursive: true, mode: 0o700 });
  return PRIVATE_IMPORT_TEMP_DIR;
}

function stripUnsafeFilenameChars(value: string): string {
  let out = '';
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    if (code <= 31 || code === 127 || '<>:"/\\|?*'.includes(ch)) {
      out += '_';
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Produces a safe display-only filename without directory traversal, control
 * characters, or unsafe length. Never used as a filesystem path.
 */
export function sanitizeDisplayFileName(rawName: string, fallback = 'statement'): string {
  const base = path.basename(rawName || fallback);
  const cleaned = stripUnsafeFilenameChars(base).trim();
  const safe = cleaned.length > 0 ? cleaned : fallback;
  return safe.slice(0, 255);
}

/** Generates a safe server-side UUID filename with the validated extension. */
export function generateSafeServerFileName(extension: '.csv' | '.pdf'): string {
  return `imp_${randomUUID()}${extension}`;
}

/** Removes a temporary uploaded file immediately after processing. */
export async function cleanupTempFile(filePath: string | undefined): Promise<void> {
  if (!filePath) return;
  try {
    await fs.rm(filePath, { force: true });
  } catch {
    // Cleanup errors must not mask primary request/processing responses.
  }
}

function createImportUploader(options: {
  extension: '.csv' | '.pdf';
  allowedMimes: Set<string>;
  maxBytes: number;
  typeLabel: string;
}): RequestHandler {
  const storage = multer.diskStorage({
    destination(_req, _file, cb) {
      try {
        cb(null, ensurePrivateTempDir());
      } catch (error) {
        cb(error as Error, '');
      }
    },
    filename(_req, _file, cb) {
      cb(null, generateSafeServerFileName(options.extension));
    },
  });

  const upload = multer({
    storage,
    limits: {
      fileSize: options.maxBytes,
      files: 1,
      fields: 20,
    },
    fileFilter(_req, file, cb) {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const mime = (file.mimetype || '').toLowerCase().split(';')[0]?.trim() ?? '';

      if (ext !== options.extension) {
        cb(
          new AppError(
            415,
            'UNSUPPORTED_MEDIA_TYPE',
            `Invalid file extension. Upload a ${options.extension} ${options.typeLabel} file.`,
          ),
        );
        return;
      }

      if (!options.allowedMimes.has(mime)) {
        cb(
          new AppError(
            415,
            'UNSUPPORTED_MEDIA_TYPE',
            `Unsupported file MIME type "${mime || 'unknown'}". Upload a valid ${options.typeLabel} file.`,
          ),
        );
        return;
      }

      cb(null, true);
    },
  });

  return upload.single('file');
}

export const uploadCsvMiddleware = createImportUploader({
  extension: '.csv',
  allowedMimes: CSV_MIME_TYPES,
  maxBytes: CSV_MAX_BYTES,
  typeLabel: 'CSV',
});

export const uploadPdfMiddleware = createImportUploader({
  extension: '.pdf',
  allowedMimes: PDF_MIME_TYPES,
  maxBytes: PDF_MAX_BYTES,
  typeLabel: 'PDF',
});
