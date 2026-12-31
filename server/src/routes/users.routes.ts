import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { ApiError, asyncHandler } from '../lib/errors.js';
import { hashPassword, requireAuth, requireRole, type AuthedRequest } from '../lib/auth.js';

// ---------------------------------------------------------------------------
// User Management (admin only): who can log in and with which role.
// ---------------------------------------------------------------------------

export const usersRouter = Router();
usersRouter.use(requireAuth, requireRole('ADMIN'));

const accountSchema = z.object({
  username: z.string().trim().min(3),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  displayName: z.string().trim().min(1),
  email: z.string().trim().email().nullish(),
  role: z.enum(['USER', 'ENGINEER', 'ADMIN', 'PROCUREMENT']),
});

const patchSchema = z.object({
  displayName: z.string().trim().min(1).nullish(),
  email: z.string().trim().email().or(z.literal('')).nullish(),
  role: z.enum(['USER', 'ENGINEER', 'ADMIN', 'PROCUREMENT']).nullish(),
  password: z.string().min(8).nullish(),
});

const publicAccount = (a: { id: string; username: string; displayName: string; email: string | null; role: string; createdAt: Date }) => ({
  id: a.id,
  username: a.username,
  displayName: a.displayName,
  email: a.email,
  role: a.role,
  createdAt: a.createdAt,
});

// GET /api/users - list login accounts
usersRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const accounts = await prisma.account.findMany({ orderBy: { username: 'asc' } });
    res.json(accounts.map(publicAccount));
  }),
);

// POST /api/users - create a login account
usersRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const input = accountSchema.parse(req.body);
    const exists = await prisma.account.findUnique({ where: { username: input.username } });
    if (exists) throw new ApiError(409, `Username "${input.username}" already exists`);
    const { password, email, ...rest } = input;
    const account = await prisma.account.create({
      data: { ...rest, email: email ?? null, passwordHash: await hashPassword(password) },
    });
    res.status(201).json(publicAccount(account));
  }),
);

// PATCH /api/users/:id - change role / details / password
usersRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const input = patchSchema.parse(req.body);
    const target = await prisma.account.findUnique({ where: { id: req.params.id } });
    if (!target) throw new ApiError(404, 'Account not found');
    const self = (req as AuthedRequest).account!;
    if (target.id === self.sub && input.role && input.role !== 'ADMIN') {
      throw new ApiError(400, 'You cannot demote your own account');
    }
    if (input.role === 'ENGINEER' && target.role === 'ADMIN') {
      const admins = await prisma.account.count({ where: { role: 'ADMIN' } });
      if (admins <= 1) throw new ApiError(400, 'At least one ADMIN account must remain');
    }
    const updated = await prisma.account.update({
      where: { id: req.params.id },
      data: {
        displayName: input.displayName ?? target.displayName,
        email: input.email !== undefined && input.email !== null ? input.email || null : target.email,
        role: input.role ?? target.role,
        passwordHash: input.password ? await hashPassword(input.password) : target.passwordHash,
      },
    });
    res.json(publicAccount(updated));
  }),
);

// DELETE /api/users/:id - remove a login account
usersRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const target = await prisma.account.findUnique({ where: { id: req.params.id } });
    if (!target) throw new ApiError(404, 'Account not found');
    const self = (req as AuthedRequest).account!;
    if (target.id === self.sub) throw new ApiError(400, 'You cannot delete your own account');
    if (target.role === 'ADMIN') {
      const admins = await prisma.account.count({ where: { role: 'ADMIN' } });
      if (admins <= 1) throw new ApiError(400, 'At least one ADMIN account must remain');
    }
    await prisma.account.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  }),
);
