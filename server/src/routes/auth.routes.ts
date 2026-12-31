import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { ApiError, asyncHandler } from '../lib/errors.js';
import { hashPassword, requireAuth, signToken, verifyPassword, type AuthedRequest } from '../lib/auth.js';

export const authRouter = Router();

const loginSchema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1),
});

// POST /api/auth/login - staff login (ENGINEER / ADMIN accounts)
authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { username, password } = loginSchema.parse(req.body);
    const account = await prisma.account.findUnique({ where: { username } });
    if (!account || !(await verifyPassword(password, account.passwordHash))) {
      throw new ApiError(401, 'Invalid username or password');
    }
    const token = signToken({ sub: account.id, username: account.username, role: account.role, name: account.displayName, email: account.email });
    res.json({
      token,
      account: { username: account.username, role: account.role, displayName: account.displayName, email: account.email },
    });
  }),
);

// GET /api/auth/me - resolve the bearer token back to an account
authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const session = (req as AuthedRequest).account!;
    const account = await prisma.account.findUnique({ where: { id: session.sub } });
    if (!account) throw new ApiError(401, 'Account no longer exists');
    res.json({ username: account.username, role: account.role, displayName: account.displayName, email: account.email });
  }),
);

// POST /api/auth/setup - one-time bootstrap of the first ADMIN account.
// Disabled once any account exists, so it cannot be abused later.
authRouter.post(
  '/setup',
  asyncHandler(async (req, res) => {
    const count = await prisma.account.count();
    if (count > 0) throw new ApiError(409, 'Accounts already exist — setup endpoint is closed');
    const { username, password, displayName } = z
      .object({ username: z.string().min(3), password: z.string().min(8), displayName: z.string().min(1) })
      .parse(req.body);
    const account = await prisma.account.create({
      data: { username, displayName, role: 'ADMIN', passwordHash: await hashPassword(password) },
    });
    res.status(201).json({ username: account.username, role: account.role });
  }),
);
