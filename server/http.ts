import type { Request, Response, NextFunction } from 'express';
import { ValidationError } from './validation.js';
import { AiError } from './ai.js';
import { WeatherError } from './weather.js';

export function asyncHandler(fn: (req: Request, res: Response, next: NextFunction) => Promise<void> | void) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (res.headersSent) return;
  if (err instanceof ValidationError) {
    res.status(err.status || 400).json({ error: { code: err.code, message: err.message, fieldErrors: err.fieldErrors } });
    return;
  }
  if (err instanceof AiError) {
    const status = err.code === 'not_configured' ? 503 : err.code === 'auth' ? 502 : err.code === 'rate_limit' ? 429 : 502;
    res.status(status).json({ error: { code: `ai_${err.code}`, message: err.message } });
    return;
  }
  if (err instanceof WeatherError) {
    res.status(503).json({ error: { code: `weather_${err.code}`, message: err.message } });
    return;
  }
  // SQLite uniqueness + known errors
  const msg = err instanceof Error ? err.message : String(err);
  if (/UNIQUE constraint failed/.test(msg)) {
    res.status(409).json({ error: { code: 'conflict', message: 'A record with that value already exists.' } });
    return;
  }
  console.error('[error]', err);
  res.status(500).json({ error: { code: 'internal', message: 'Something went wrong. Please try again.' } });
}

export function notFoundApi(_req: Request, res: Response): void {
  res.status(404).json({ error: { code: 'not_found', message: 'Not found.' } });
}
