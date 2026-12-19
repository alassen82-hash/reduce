import "server-only";
import { and, eq, gt } from "drizzle-orm";
import { getDb } from "./db/client";
import { loginAttempts, users } from "./db/schema";
import { getDummyHash, hashPassword, verifyPassword } from "./passwords";
import { deleteUserSessions } from "./sessions";
import type { I18nKey } from "@/i18n/da";

export const MAX_FAILED_ATTEMPTS = 5;
export const THROTTLE_WINDOW_MS = 15 * 60 * 1000;

const USERNAME_RE = /^[a-z0-9._-]{3,32}$/;

export function normaliseUsername(username: string): string {
  return username.trim().toLowerCase();
}

export function passwordError(password: string): I18nKey | null {
  return password.length >= 8 ? null : "auth.passwordRules";
}

type AccountErrors = Partial<Record<"username" | "displayName" | "password", I18nKey>>;

export async function createAccount(input: {
  username: string;
  displayName: string;
  password: string;
}): Promise<{ ok: true; userId: string } | { ok: false; errors: AccountErrors }> {
  const username = normaliseUsername(input.username);
  const displayName = input.displayName.trim();
  const errors: AccountErrors = {};
  if (!USERNAME_RE.test(username)) errors.username = "auth.usernameRules";
  if (!displayName) errors.displayName = "auth.displayNameRequired";
  const pwErr = passwordError(input.password);
  if (pwErr) errors.password = pwErr;
  if (Object.keys(errors).length) return { ok: false, errors };

  const db = getDb();
  if (db.select({ id: users.id }).from(users).where(eq(users.username, username)).get()) {
    return { ok: false, errors: { username: "auth.usernameTaken" } };
  }
  const passwordHash = await hashPassword(input.password);
  try {
    const row = db.insert(users).values({ username, displayName, passwordHash }).returning({ id: users.id }).get();
    return { ok: true, userId: row.id };
  } catch {
    // a concurrent sign-up took the name between the check and the insert
    return { ok: false, errors: { username: "auth.usernameTaken" } };
  }
}

function recentFailures(username: string, now: number): number[] {
  return getDb()
    .select({ at: loginAttempts.attemptedAt })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.username, username), gt(loginAttempts.attemptedAt, now - THROTTLE_WINDOW_MS)))
    .all()
    .map((r) => r.at);
}

export async function authenticate(
  rawUsername: string,
  password: string,
  now = Date.now(),
): Promise<{ ok: true; userId: string } | { ok: false; error: "auth.invalidCredentials" | "auth.throttled" }> {
  const username = normaliseUsername(rawUsername);
  const db = getDb();

  if (recentFailures(username, now).length >= MAX_FAILED_ATTEMPTS) {
    return { ok: false, error: "auth.throttled" };
  }

  const user = db.select().from(users).where(eq(users.username, username)).get();
  // always verify a hash, so unknown usernames take the same time
  const valid = await verifyPassword(user?.passwordHash ?? (await getDummyHash()), password);

  if (!user || !valid) {
    db.insert(loginAttempts).values({ username, attemptedAt: now }).run();
    return { ok: false, error: "auth.invalidCredentials" };
  }
  db.delete(loginAttempts).where(eq(loginAttempts.username, username)).run();
  return { ok: true, userId: user.id };
}

/** Owner-only, run on the PC (AC-1c). */
export async function resetPassword(
  rawUsername: string,
  newPassword: string,
): Promise<{ ok: true } | { ok: false; error: "unknown-user" | I18nKey }> {
  const username = normaliseUsername(rawUsername);
  const pwErr = passwordError(newPassword);
  if (pwErr) return { ok: false, error: pwErr };
  const db = getDb();
  const user = db.select({ id: users.id }).from(users).where(eq(users.username, username)).get();
  if (!user) return { ok: false, error: "unknown-user" };
  const passwordHash = await hashPassword(newPassword);
  db.update(users).set({ passwordHash }).where(eq(users.id, user.id)).run();
  deleteUserSessions(user.id);
  db.delete(loginAttempts).where(eq(loginAttempts.username, username)).run();
  return { ok: true };
}

export function getUser(userId: string): { id: string; username: string; displayName: string } | null {
  return (
    getDb()
      .select({ id: users.id, username: users.username, displayName: users.displayName })
      .from(users)
      .where(eq(users.id, userId))
      .get() ?? null
  );
}
