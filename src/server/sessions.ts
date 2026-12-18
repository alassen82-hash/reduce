import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "./db/client";
import { sessions } from "./db/schema";

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days, sliding
export const SESSION_COOKIE = "madplan_session";

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Returns the raw token for the cookie; only its sha256 is stored. */
export function createSession(userId: string, now = Date.now()): string {
  const token = randomBytes(32).toString("base64url");
  getDb().insert(sessions).values({ id: hashToken(token), userId, expiresAt: now + SESSION_TTL_MS }).run();
  return token;
}

export function validateSession(token: string, now = Date.now()): { userId: string } | null {
  if (!token) return null;
  const db = getDb();
  const id = hashToken(token);
  const row = db.select().from(sessions).where(eq(sessions.id, id)).get();
  if (!row) return null;
  if (row.expiresAt <= now) {
    db.delete(sessions).where(eq(sessions.id, id)).run();
    return null;
  }
  // slide the expiry, but write at most about once a day
  if (row.expiresAt - now < SESSION_TTL_MS - 24 * 60 * 60 * 1000) {
    db.update(sessions).set({ expiresAt: now + SESSION_TTL_MS }).where(eq(sessions.id, id)).run();
  }
  return { userId: row.userId };
}

export function deleteSession(token: string): void {
  getDb().delete(sessions).where(eq(sessions.id, hashToken(token))).run();
}

export function deleteUserSessions(userId: string): void {
  getDb().delete(sessions).where(eq(sessions.userId, userId)).run();
}
