import type { Request, RequestHandler } from 'express';
import type { ZodType } from 'zod';

export interface ValidationSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

type ValidatedProperty = keyof ValidationSchemas;

function setValidatedProperty(req: Request, property: ValidatedProperty, value: unknown): void {
  // Express 5 defines `req.query` as a prototype getter, so plain assignment
  // throws in strict mode. Defining an own property shadows the getter and
  // exposes the parsed value to every downstream handler.
  Object.defineProperty(req, property, {
    value,
    writable: true,
    enumerable: true,
    configurable: true,
  });
}

/**
 * Validates request parts with Zod schemas and replaces them with the parsed,
 * typed results. ZodError is forwarded to the centralized error handler, which
 * converts it into a 400 VALIDATION_ERROR response.
 *
 * Usage:
 *   router.post('/', validate({ body: createThingSchema }), createThing);
 */
export function validate(schemas: ValidationSchemas): RequestHandler {
  return (req, _res, next) => {
    try {
      if (schemas.params) setValidatedProperty(req, 'params', schemas.params.parse(req.params));
      if (schemas.query) setValidatedProperty(req, 'query', schemas.query.parse(req.query));
      if (schemas.body) setValidatedProperty(req, 'body', schemas.body.parse(req.body));
      next();
    } catch (error) {
      next(error);
    }
  };
}
