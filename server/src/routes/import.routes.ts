import { Router } from 'express';
import {
  cancel,
  confirm,
  getById,
  list,
  mapColumns,
  updateRow,
  uploadCsv,
  uploadPdf,
} from '../controllers/import.controller';
import { importRateLimiter } from '../middleware/rateLimit';
import { requireAuth } from '../middleware/requireAuth';
import { requireDatabase } from '../middleware/requireDatabase';
import { uploadCsvMiddleware, uploadPdfMiddleware } from '../middleware/upload';
import { validate } from '../middleware/validate';
import {
  columnMappingBodySchema,
  confirmImportBodySchema,
  importIdParamsSchema,
  importRowParamsSchema,
  listImportsQuerySchema,
  updateImportRowBodySchema,
  uploadImportBodySchema,
} from '../validators/import.validators';

/**
 * Statement import routes mounted at `/api/imports`.
 *
 * Every route requires a connected database and a valid Bearer access token.
 * Multipart uploads run Multer before `validate({ body })` so `req.body`
 * fields (`workspaceId`, optional `mapping`) are populated from the form.
 */
export const importRouter = Router();

importRouter.use(requireDatabase, requireAuth);

importRouter.get('/', validate({ query: listImportsQuerySchema }), list);
importRouter.post(
  '/csv',
  importRateLimiter,
  uploadCsvMiddleware,
  validate({ body: uploadImportBodySchema }),
  uploadCsv,
);
importRouter.post(
  '/pdf',
  importRateLimiter,
  uploadPdfMiddleware,
  validate({ body: uploadImportBodySchema }),
  uploadPdf,
);
importRouter.get('/:id', validate({ params: importIdParamsSchema }), getById);
importRouter.post(
  '/:id/mapping',
  validate({ params: importIdParamsSchema, body: columnMappingBodySchema }),
  mapColumns,
);
importRouter.patch(
  '/:id/rows/:rowId',
  validate({ params: importRowParamsSchema, body: updateImportRowBodySchema }),
  updateRow,
);
importRouter.post(
  '/:id/confirm',
  validate({ params: importIdParamsSchema, body: confirmImportBodySchema }),
  confirm,
);
importRouter.post('/:id/cancel', validate({ params: importIdParamsSchema }), cancel);
