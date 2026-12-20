import type { Request, Response } from 'express';
import { cleanupTempFile, sanitizeDisplayFileName } from '../middleware/upload';
import {
  applyImportMapping,
  cancelImport,
  confirmImport,
  createCsvImport,
  createPdfImport,
  getImport,
  listImports,
  updateImportRow,
} from '../services/imports';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import type {
  ColumnMappingInput,
  ConfirmImportBody,
  ImportIdParams,
  ImportRowParams,
  ListImportsQuery,
  UpdateImportRowInput,
  UploadImportBody,
} from '../validators/import.validators';

function getAuthenticatedUserId(req: Request): string {
  const userId = req.auth?.userId;
  if (!userId) {
    throw AppError.unauthorized('Authentication is required.');
  }
  return userId;
}

/** POST /api/imports/csv — uploads, parses, validates, and stages a CSV statement. */
export const uploadCsv = asyncHandler(async (req: Request, res: Response) => {
  const file = req.file;
  try {
    if (!file) {
      throw AppError.badRequest('Upload a CSV file using the "file" field.');
    }

    const body = req.body as UploadImportBody;
    const result = await createCsvImport({
      userId: getAuthenticatedUserId(req),
      workspaceId: body.workspaceId,
      filePath: file.path,
      fileName: sanitizeDisplayFileName(file.originalname, 'statement.csv'),
      storedFileName: file.filename,
      mapping: body.mapping,
    });

    sendSuccess(res, { import: result }, 201);
  } finally {
    await cleanupTempFile(file?.path);
  }
});

/** POST /api/imports/pdf — uploads, extracts, validates, and stages a PDF statement. */
export const uploadPdf = asyncHandler(async (req: Request, res: Response) => {
  const file = req.file;
  try {
    if (!file) {
      throw AppError.badRequest('Upload a PDF file using the "file" field.');
    }

    const body = req.body as UploadImportBody;
    const result = await createPdfImport({
      userId: getAuthenticatedUserId(req),
      workspaceId: body.workspaceId,
      filePath: file.path,
      fileName: sanitizeDisplayFileName(file.originalname, 'statement.pdf'),
      storedFileName: file.filename,
    });

    sendSuccess(res, { import: result }, 201);
  } finally {
    await cleanupTempFile(file?.path);
  }
});

/** GET /api/imports — paginated import history for one workspace. */
export const list = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ListImportsQuery;
  const result = await listImports(getAuthenticatedUserId(req), query);
  sendSuccess(res, result);
});

/** GET /api/imports/:id — full staged import preview and row details. */
export const getById = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params as ImportIdParams;
  const result = await getImport(getAuthenticatedUserId(req), id);
  sendSuccess(res, { import: result });
});

/** POST /api/imports/:id/mapping — applies manual CSV column mapping. */
export const mapColumns = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params as ImportIdParams;
  const result = await applyImportMapping(
    getAuthenticatedUserId(req),
    id,
    req.body as ColumnMappingInput,
  );
  sendSuccess(res, { import: result });
});

/** PATCH /api/imports/:id/rows/:rowId — edits a staged row before confirmation. */
export const updateRow = asyncHandler(async (req: Request, res: Response) => {
  const { id, rowId } = req.params as ImportRowParams;
  const result = await updateImportRow(
    getAuthenticatedUserId(req),
    id,
    rowId,
    req.body as UpdateImportRowInput,
  );
  sendSuccess(res, { import: result });
});

/** POST /api/imports/:id/confirm — confirms selected rows into transactions. */
export const confirm = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params as ImportIdParams;
  const result = await confirmImport(
    getAuthenticatedUserId(req),
    id,
    req.body as ConfirmImportBody,
  );
  sendSuccess(res, { import: result });
});

/** POST /api/imports/:id/cancel — cancels an unconfirmed import batch. */
export const cancel = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params as ImportIdParams;
  const result = await cancelImport(getAuthenticatedUserId(req), id);
  sendSuccess(res, { import: result });
});
