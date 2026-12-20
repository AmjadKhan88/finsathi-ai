import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { errorHandler } from '../../middleware/errorHandler';
import { notFoundHandler } from '../../middleware/notFound';
import { validate } from '../../middleware/validate';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/apiResponse';
import { asyncHandler } from '../../utils/asyncHandler';

function buildTestApp() {
  const app = express();
  app.use(express.json({ limit: '1kb' }));

  app.post(
    '/echo',
    validate({ body: z.object({ name: z.string().min(2) }).strict() }),
    (req, res) => {
      sendSuccess(res, req.body, 201);
    },
  );

  app.get(
    '/search',
    validate({
      query: z.object({
        limit: z.coerce.number().int().min(1).max(10).default(5),
      }),
    }),
    (req, res) => {
      sendSuccess(res, req.query);
    },
  );

  app.get(
    '/items/:id',
    validate({ params: z.object({ id: z.string().regex(/^\d+$/, 'id must be numeric') }) }),
    (req, res) => {
      sendSuccess(res, req.params);
    },
  );

  app.get('/conflict', (_req, _res, next) => {
    next(AppError.conflict('Already exists.'));
  });

  app.get(
    '/async-failure',
    asyncHandler(async () => {
      throw new Error('boom-secret-internal-detail');
    }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

const app = buildTestApp();

describe('request validation middleware', () => {
  it('replaces the request body with the parsed value', async () => {
    const response = await request(app).post('/echo').send({ name: 'FinSathi' });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ success: true, data: { name: 'FinSathi' } });
  });

  it('returns VALIDATION_ERROR details for invalid bodies', async () => {
    const response = await request(app).post('/echo').send({ name: 'F' });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details).toEqual([
      { path: 'name', message: expect.any(String) },
    ]);
  });

  it('rejects unknown keys on strict schemas', async () => {
    const response = await request(app).post('/echo').send({ name: 'FinSathi', admin: true });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(
      response.body.error.details.some((detail: { message: string }) =>
        detail.message.includes('Unrecognized key'),
      ),
    ).toBe(true);
  });

  it('coerces and defaults query parameters (Express 5 getter compatibility)', async () => {
    const withQuery = await request(app).get('/search?limit=3');
    expect(withQuery.status).toBe(200);
    expect(withQuery.body).toEqual({ success: true, data: { limit: 3 } });

    const withDefault = await request(app).get('/search');
    expect(withDefault.status).toBe(200);
    expect(withDefault.body).toEqual({ success: true, data: { limit: 5 } });

    const invalid = await request(app).get('/search?limit=50');
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
    expect(invalid.body.error.details[0].path).toBe('limit');
  });

  it('validates route params', async () => {
    const valid = await request(app).get('/items/42');
    expect(valid.status).toBe(200);
    expect(valid.body).toEqual({ success: true, data: { id: '42' } });

    const invalid = await request(app).get('/items/abc');
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
    expect(invalid.body.error.details[0]).toEqual({ path: 'id', message: 'id must be numeric' });
  });
});

describe('centralized error handling', () => {
  it('returns malformed JSON as a 400 envelope', async () => {
    const response = await request(app)
      .post('/echo')
      .set('Content-Type', 'application/json')
      .send('{"name": ');

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Malformed JSON in request body.' },
    });
  });

  it('maps oversized JSON bodies to 413 PAYLOAD_TOO_LARGE', async () => {
    const response = await request(app)
      .post('/echo')
      .send({ name: 'x'.repeat(2000) });

    expect(response.status).toBe(413);
    expect(response.body).toMatchObject({
      success: false,
      error: { code: 'PAYLOAD_TOO_LARGE' },
    });
  });

  it('maps AppError instances to their status and code', async () => {
    const response = await request(app).get('/conflict');

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      success: false,
      error: { code: 'CONFLICT', message: 'Already exists.' },
    });
  });

  it('returns a generic 500 without leaking internal error details', async () => {
    const response = await request(app).get('/async-failure');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' },
    });
    expect(JSON.stringify(response.body)).not.toContain('boom-secret-internal-detail');
  });

  it('maps unknown routes to 404 NOT_FOUND', async () => {
    const response = await request(app).get('/missing');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: { code: 'NOT_FOUND', message: 'The requested resource was not found.' },
    });
  });
});
