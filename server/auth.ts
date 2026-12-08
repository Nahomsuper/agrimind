import { randomBytes, scryptSync, timingSafeEqual, createHmac } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { id, nowIso, one, run } from './db.js';

export const SESSION_COOKIE = 'agrimind_session';
const SESSION_DAYS = 30;

export type Role = 'farmer' | 'professional' | 'business' | 'admin';

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  region: string | null;
  woreda: string | null;
  phone: string | null;
  language: string;
  active: boolean;
  created_at: string;
  updated_at: string;
}

interface UserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  password_salt: string;
  role: Role;
  region: string | null;
  woreda: string | null;
  phone: string | null;
  language: string;
  active: number;
  created_at: string;
  updated_at: string;
}

export function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const s = salt ?? randomBytes(16).toString('hex');
  const hash = scryptSync(password, s, 64).toString('hex');
  return { hash, salt: s };
}

export function verifyPassword(password: string, hash: string, salt: string): boolean {
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

export function sanitizeUser(row: UserRow): SafeUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    region: row.region,
    woreda: row.woreda,
    phone: row.phone,
    language: row.language ?? 'en',
    active: row.active === 1,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function createSession(userId: string): string {
  const token = randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  run('INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?,?,?,?)', token, userId, expires, nowIso());
  return token;
}

export function destroySession(token: string): void {
  run('DELETE FROM sessions WHERE token = ?', token);
}

export function sessionCookieValue(token: string): string {
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 24 * 60 * 60}${
    process.env.NODE_ENV === 'production' ? '; Secure' : ''
  }`;
}

export function clearCookieValue(): string {
  return `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

export function getUserFromRequest(req: Request): SafeUser | null {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  if (!token) return null;
  const session = one('SELECT user_id, expires_at FROM sessions WHERE token = ?', token) as
    | { user_id: string; expires_at: string }
    | undefined;
  if (!session) return null;
  if (new Date(session.expires_at).getTime() < Date.now()) {
    destroySession(token);
    return null;
  }
  const user = one('SELECT * FROM users WHERE id = ?', session.user_id) as UserRow | undefined;
  if (!user || user.active !== 1) return null;
  return sanitizeUser(user);
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const user = getUserFromRequest(req);
  if (!user) {
    res.status(401).json({ error: { code: 'unauthenticated', message: 'Authentication required.' } });
    return;
  }
  req.user = user;
  next();
}

export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = getUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: { code: 'unauthenticated', message: 'Authentication required.' } });
      return;
    }
    if (!roles.includes(user.role)) {
      res.status(403).json({ error: { code: 'forbidden', message: 'You do not have permission to perform this action.' } });
      return;
    }
    req.user = user;
    next();
  };
}

/** Reject cross-origin state-changing requests (defense in depth alongside SameSite=Lax). */
export function checkOrigin(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  const origin = req.headers.origin;
  if (origin) {
    const host = req.headers.host ?? '';
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host) {
        res.status(403).json({ error: { code: 'bad_origin', message: 'Cross-origin request rejected.' } });
        return;
      }
    } catch {
      res.status(403).json({ error: { code: 'bad_origin', message: 'Cross-origin request rejected.' } });
      return;
    }
  }
  next();
}

export function findUserByEmail(email: string): UserRow | undefined {
  return one('SELECT * FROM users WHERE email = ? COLLATE NOCASE', email) as UserRow | undefined;
}

export function createUser(input: {
  name: string;
  email: string;
  password: string;
  role?: Role;
  region?: string | null;
  woreda?: string | null;
  phone?: string | null;
  language?: string;
}): SafeUser {
  const { hash, salt } = hashPassword(input.password);
  const ts = nowIso();
  const userId = id();
  run(
    `INSERT INTO users (id, name, email, password_hash, password_salt, role, region, woreda, phone, language, active, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,1,?,?)`,
    userId,
    input.name,
    input.email.toLowerCase(),
    hash,
    salt,
    input.role ?? 'farmer',
    input.region ?? null,
    input.woreda ?? null,
    input.phone ?? null,
    input.language ?? 'en',
    ts,
    ts,
  );
  const row = one('SELECT * FROM users WHERE id = ?', userId) as unknown as UserRow;
  return sanitizeUser(row);
}

// Signed (not encrypted) helper for short-lived tokens if needed.
export function sign(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('hex');
}

declare module 'express' {
  interface Request {
    user?: SafeUser;
  }
}
