import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { ApiError } from './errors.js';

// ---------------------------------------------------------------------------
// Lightweight staff auth for the MIS-only areas (asset completion, bulk CSV).
// USER is the general employee login: files Wi-Fi / Share Folder requests and
// follows their own status; everything MIS-owned needs ENGINEER or above.
// Passwords: scrypt with per-user salt. Sessions: stateless HMAC-signed tokens
// (no extra dependency); swap for AD-backed SSO once LDAP goes live.
// ---------------------------------------------------------------------------

export type Role = 'USER' | 'ENGINEER' | 'ADMIN' | 'PROCUREMENT';

export interface SessionPayload {
  sub: string;
  username: string;
  role: Role;
  name: string;
  /** Account e-mail — lets "My requests" match submissions without a DB hit. */
  email?: string | null;
  exp: number;
}

export interface AuthedRequest extends Request {
  account?: SessionPayload;
}

const SECRET = process.env.AUTH_SECRET || 'dmr-dev-secret-change-me';
const TTL_MS = 12 * 60 * 60 * 1000;

function scryptHex(password: string, salt: string): Promise<string> {
  return new Promise((resolve, reject) =>
    crypto.scrypt(password, salt, 64, (err, derived) => (err ? reject(err) : resolve(derived.toString('hex')))),
  );
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  return `scrypt:${salt}:${await scryptHex(password, salt)}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, salt, hash] = stored.split(':');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const test = Buffer.from(await scryptHex(password, salt), 'hex');
  const expected = Buffer.from(hash, 'hex');
  return test.length === expected.length && crypto.timingSafeEqual(test, expected);
}

export function signToken(p: Omit<SessionPayload, 'exp'>): string {
  const body = Buffer.from(JSON.stringify({ ...p, exp: Date.now() + TTL_MS })).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyToken(token: string): SessionPayload | null {
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString()) as SessionPayload;
    return payload.exp > Date.now() ? payload : null;
  } catch {
    return null;
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
  const payload = token ? verifyToken(token) : null;
  if (!payload) return next(new ApiError(401, 'Authentication required — staff login'));
  (req as AuthedRequest).account = payload;
  next();
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const account = (req as AuthedRequest).account;
    if (!account || !roles.includes(account.role)) {
      return next(new ApiError(403, `Requires role: ${roles.join(' or ')}`));
    }
    next();
  };
}
