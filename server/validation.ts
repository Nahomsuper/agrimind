export class ValidationError extends Error {
  status = 400;
  code = 'validation';
  fieldErrors: Record<string, string>;
  constructor(message: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.fieldErrors = fieldErrors;
  }
}

export function isEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

export function reqString(value: unknown, field: string, opts: { min?: number; max?: number; optional?: boolean } = {}): string {
  if (value === undefined || value === null || value === '') {
    if (opts.optional) return '';
    throw new ValidationError(`${field} is required`, { [field]: 'required' });
  }
  if (typeof value !== 'string') throw new ValidationError(`${field} must be text`, { [field]: 'invalid' });
  const v = value.trim();
  if (!v) {
    if (opts.optional) return '';
    throw new ValidationError(`${field} is required`, { [field]: 'required' });
  }
  if (opts.min && v.length < opts.min) throw new ValidationError(`${field} is too short`, { [field]: `min ${opts.min}` });
  if (opts.max && v.length > opts.max) throw new ValidationError(`${field} is too long`, { [field]: `max ${opts.max}` });
  return v;
}

export function optString(value: unknown, field: string, max = 5000): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') throw new ValidationError(`${field} must be text`, { [field]: 'invalid' });
  const v = value.trim();
  if (!v) return null;
  if (v.length > max) throw new ValidationError(`${field} is too long`, { [field]: `max ${max}` });
  return v;
}

export function optNumber(value: unknown, field: string, opts: { min?: number; max?: number } = {}): number | null {
  if (value === undefined || value === null || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) throw new ValidationError(`${field} must be a number`, { [field]: 'invalid' });
  if (opts.min !== undefined && n < opts.min) throw new ValidationError(`${field} too small`, { [field]: `min ${opts.min}` });
  if (opts.max !== undefined && n > opts.max) throw new ValidationError(`${field} too large`, { [field]: `max ${opts.max}` });
  return n;
}

export function optDate(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') throw new ValidationError(`${field} must be a date`, { [field]: 'invalid' });
  const v = value.trim();
  if (!v) return null;
  // Accept YYYY-MM-DD or full ISO; normalize to date or ISO.
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const d = new Date(v + 'T00:00:00Z');
    if (Number.isNaN(d.getTime())) throw new ValidationError(`${field} is not a valid date`, { [field]: 'invalid' });
    return v;
  }
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw new ValidationError(`${field} is not a valid date`, { [field]: 'invalid' });
  return d.toISOString().slice(0, 10);
}

export function reqDate(value: unknown, field: string): string {
  const v = optDate(value, field);
  if (!v) throw new ValidationError(`${field} is required`, { [field]: 'required' });
  return v;
}

export function oneOf<T extends string>(value: unknown, field: string, allowed: readonly T[], optional = false): T | null {
  if (value === undefined || value === null || value === '') {
    if (optional) return null;
    throw new ValidationError(`${field} is required`, { [field]: 'required' });
  }
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw new ValidationError(`${field} must be one of: ${allowed.join(', ')}`, { [field]: 'invalid' });
  }
  return value as T;
}
