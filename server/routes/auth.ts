import { Router } from 'express';
import {
  createSession,
  createUser,
  destroySession,
  findUserByEmail,
  getUserFromRequest,
  parseCookies,
  requireAuth,
  sanitizeUser,
  sessionCookieValue,
  clearCookieValue,
  verifyPassword,
  hashPassword,
  SESSION_COOKIE,
  type Role,
} from '../auth.js';
import { audit, run, one, nowIso, getSetting } from '../db.js';
import { asyncHandler } from '../http.js';
import { isEmail, optString, reqString, ValidationError } from '../validation.js';
import { REGION_NAMES } from '../ethiopia.js';

export const authRouter = Router();

const ROLES: Role[] = ['farmer', 'professional', 'business']; // admin is not self-assignable

const loginAttempts = new Map<string, { count: number; resetAt: number }>();
function rateLimited(key: string, max = 10, windowMs = 15 * 60 * 1000): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt < now) {
    loginAttempts.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  entry.count += 1;
  return entry.count > max;
}

authRouter.post(
  '/register',
  asyncHandler(async (req, res) => {
    if (rateLimited(`register:${req.ip}`, 20)) throw new ValidationError('Too many attempts. Try again later.');
    if (getSetting('registration_open', 'true') === 'false') throw new ValidationError('Registration is currently closed. Contact an administrator.');
    const body = req.body ?? {};
    const name = reqString(body.name, 'name', { min: 2, max: 120 });
    const email = reqString(body.email, 'email', { max: 200 });
    if (!isEmail(email)) throw new ValidationError('Enter a valid email address', { email: 'invalid' });
    const password = reqString(body.password, 'password', { min: 8, max: 200 });
    if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
      throw new ValidationError('Password must contain letters and numbers', { password: 'weak' });
    }
    const role = (body.role ?? 'farmer') as Role;
    if (!ROLES.includes(role)) throw new ValidationError('Choose a valid account type', { role: 'invalid' });
    const region = optString(body.region, 'region', 120);
    if (region && !REGION_NAMES.includes(region)) throw new ValidationError('Choose a valid Ethiopian region', { region: 'invalid' });
    const woreda = optString(body.woreda, 'woreda', 120);
    const phone = optString(body.phone, 'phone', 40);
    const language = body.language === 'am' ? 'am' : 'en';

    if (findUserByEmail(email)) throw new ValidationError('An account with that email already exists', { email: 'taken' });

    const user = createUser({ name, email, password, role, region, woreda, phone, language });
    const token = createSession(user.id);
    audit(user.id, 'register', 'user', user.id);
    res.setHeader('Set-Cookie', sessionCookieValue(token));
    res.status(201).json({ user });
  }),
);

authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const email = reqString(body.email, 'email', { max: 200 });
    const password = reqString(body.password, 'password', { max: 200 });
    const key = `login:${req.ip}:${email.toLowerCase()}`;
    if (rateLimited(key)) throw new ValidationError('Too many attempts. Try again in a few minutes.');

    const row = findUserByEmail(email);
    if (!row || !verifyPassword(password, row.password_hash, row.password_salt)) {
      throw new ValidationError('Incorrect email or password');
    }
    if (row.active !== 1) throw new ValidationError('This account has been deactivated. Contact an administrator.');
    const user = sanitizeUser(row);
    const token = createSession(user.id);
    audit(user.id, 'login', 'user', user.id);
    res.setHeader('Set-Cookie', sessionCookieValue(token));
    res.json({ user });
  }),
);

authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[SESSION_COOKIE];
    if (token) destroySession(token);
    res.setHeader('Set-Cookie', clearCookieValue());
    res.json({ ok: true });
  }),
);

authRouter.get(
  '/me',
  asyncHandler(async (req, res) => {
    const user = getUserFromRequest(req);
    res.json({ user });
  }),
);

authRouter.patch(
  '/profile',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const body = req.body ?? {};
    const name = body.name !== undefined ? reqString(body.name, 'name', { min: 2, max: 120 }) : undefined;
    const region = body.region !== undefined ? (optString(body.region, 'region', 120) ?? null) : undefined;
    if (region && !REGION_NAMES.includes(region)) throw new ValidationError('Choose a valid Ethiopian region', { region: 'invalid' });
    const woreda = body.woreda !== undefined ? (optString(body.woreda, 'woreda', 120) ?? null) : undefined;
    const phone = body.phone !== undefined ? (optString(body.phone, 'phone', 40) ?? null) : undefined;
    const language = body.language !== undefined ? (body.language === 'am' ? 'am' : 'en') : undefined;

    const current = one('SELECT * FROM users WHERE id = ?', user.id)!;
    run(
      `UPDATE users SET name = ?, region = ?, woreda = ?, phone = ?, language = ?, updated_at = ? WHERE id = ?`,
      name ?? (current.name as string),
      region !== undefined ? region : ((current.region as string | null) ?? null),
      woreda !== undefined ? woreda : ((current.woreda as string | null) ?? null),
      phone !== undefined ? phone : ((current.phone as string | null) ?? null),
      language ?? (current.language as string) ?? 'en',
      nowIso(),
      user.id,
    );
    const updated = one('SELECT * FROM users WHERE id = ?', user.id)!;
    // sanitizeUser expects password fields but ignores extras
    res.json({ user: sanitizeUser(updated as never) });
  }),
);

// change password
authRouter.post(
  '/change-password',
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const currentPassword = reqString(body.currentPassword, 'currentPassword');
    const newPassword = reqString(body.newPassword, 'newPassword', { min: 8, max: 200 });
    const row = one('SELECT * FROM users WHERE id = ?', req.user!.id) as unknown as { password_hash: string; password_salt: string };
    if (!verifyPassword(currentPassword, row.password_hash, row.password_salt)) throw new ValidationError('Current password is incorrect');
    const { hash, salt } = hashPassword(newPassword);
    run('UPDATE users SET password_hash = ?, password_salt = ?, updated_at = ? WHERE id = ?', hash, salt, nowIso(), req.user!.id);
    audit(req.user!.id, 'change_password', 'user', req.user!.id);
    res.json({ ok: true });
  }),
);

