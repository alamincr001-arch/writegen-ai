import type { Request, Response, NextFunction } from 'express';
import { eq, sql } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifyLocalToken } from '../lib/auth-tokens.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

export type DbUser = typeof users.$inferSelect;

export interface AuthRequest extends Request {
  dbUser?: DbUser;
}

const INITIAL_ADMIN_EMAIL = (process.env['INITIAL_ADMIN_EMAIL'] || 'alamincr001@gmail.com').toLowerCase();

export async function syncOrFetchUser(
  uid: string,
  email: string,
  displayName?: string,
): Promise<DbUser> {
  const normalizedEmail = email.toLowerCase();
  const existing = await db
    .select()
    .from(users)
    .where(eq(users.uid, uid))
    .limit(1);

  if (existing.length > 0) {
    return existing[0];
  }

  // Check if user exists by email (e.g. local signup then Google login with same email)
  const byEmail = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (byEmail.length > 0) {
    return byEmail[0];
  }

  // Determine initial admin status cleanly
  const countRes = await db.select({ count: sql<number>`count(*)::int` }).from(users);
  const totalUsers = countRes[0]?.count ?? 0;
  const shouldBeAdmin =
    normalizedEmail === INITIAL_ADMIN_EMAIL || totalUsers === 0;

  const fallbackName =
    displayName?.trim() ||
    normalizedEmail.split('@')[0]?.replace(/[._-]/g, ' ') ||
    'Writer';

  const inserted = await db
    .insert(users)
    .values({
      uid,
      email: normalizedEmail,
      name: fallbackName,
      role: shouldBeAdmin ? 'admin' : 'user',
      plan: shouldBeAdmin ? 'pro' : 'free',
      credits: shouldBeAdmin ? 1200 : 50,
      monthlyCreditsLimit: shouldBeAdmin ? 1200 : 50,
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: { email: normalizedEmail, updatedAt: new Date() },
    })
    .returning();

  return inserted[0];
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }

  try {
    if (token.startsWith('wg.')) {
      const localPayload = verifyLocalToken(token);
      if (!localPayload) {
        res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
        return;
      }
      const rows = await db
        .select()
        .from(users)
        .where(eq(users.uid, localPayload.uid))
        .limit(1);
      if (rows.length === 0) {
        res.status(401).json({ error: 'Account not found.' });
        return;
      }
      req.dbUser = rows[0];
      next();
      return;
    }

    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email || `${decoded.uid}@firebase.local`;
    const name = typeof decoded.name === 'string' ? decoded.name : undefined;
    req.dbUser = await syncOrFetchUser(decoded.uid, email, name);
    next();
  } catch (error) {
    console.error('Auth verification failed:', error);
    res.status(401).json({ error: 'Unauthorized: Please sign in again.' });
  }
};

export const requireAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): void => {
  if (!req.dbUser || req.dbUser.role !== 'admin') {
    res.status(403).json({ error: 'Administrator access required.' });
    return;
  }
  next();
};
