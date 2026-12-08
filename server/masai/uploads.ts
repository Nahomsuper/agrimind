import { randomBytes } from 'node:crypto';
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { UPLOADS_DIR } from '../db.js';
import { ValidationError } from '../validation.js';

const ALLOWED = new Map([['image/jpeg', 'jpg'], ['image/jpg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp']]);
export const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
export const PREPREDICT_UPLOADS = resolve(UPLOADS_DIR, 'prepredict');

mkdirSync(PREPREDICT_UPLOADS, { recursive: true });

export interface ParsedImage { mimeType: string; base64: string; extension: string; bytes: number }

export function parseDataUrl(value: unknown): ParsedImage | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') throw new ValidationError('Image must be a data URL string', { image: 'invalid' });
  const match = /^data:([\w/+.-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(value.trim());
  if (!match) throw new ValidationError('Image must be a base64 data URL', { image: 'invalid' });
  const mimeType = match[1].toLowerCase();
  if (!ALLOWED.has(mimeType)) throw new ValidationError('Only JPEG, PNG or WebP photos are supported', { image: 'mime' });
  const base64 = match[2].replace(/\s/g, '');
  const bytes = Math.floor((base64.length * 3) / 4);
  if (bytes > MAX_IMAGE_BYTES) throw new ValidationError('That photo is too large — keep it under 6 MB', { image: 'size' });

  // magic bytes
  const buf = Buffer.from(base64, 'base64');
  const okMagic =
    (mimeType === 'image/png' && buf[0] === 0x89 && buf[1] === 0x50) ||
    ((mimeType === 'image/jpeg' || mimeType === 'image/jpg') && buf[0] === 0xff && buf[1] === 0xd8) ||
    (mimeType === 'image/webp' && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP');
  if (buf.length === 0 || !okMagic) throw new ValidationError('Image content does not match its type.', { image: 'magic' });

  return { mimeType, base64, extension: ALLOWED.get(mimeType)!, bytes };
}

export function saveImage(parsed: ParsedImage | null): string | null {
  if (!parsed) return null;
  const fileName = `${Date.now()}-${randomBytes(6).toString('hex')}.${parsed.extension}`;
  const filePath = resolve(PREPREDICT_UPLOADS, fileName);
  writeFileSync(filePath, Buffer.from(parsed.base64, 'base64'));
  return `/api/prepredict/photos/${fileName}`;
}

export function readSavedPhoto(fileName: string): { data: Buffer; mime: string } | null {
  // path traversal protection
  if (!/^[a-zA-Z0-9._-]+$/.test(fileName)) return null;
  const abs = resolve(PREPREDICT_UPLOADS, fileName);
  if (!abs.startsWith(PREPREDICT_UPLOADS)) return null;
  if (!existsSync(abs)) return null;
  const ext = fileName.split('.').pop() ?? '';
  const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
  return { data: readFileSync(abs), mime };
}
