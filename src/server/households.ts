import "server-only";
import { randomInt } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { getDb } from "./db/client";
import { households, members, users } from "./db/schema";
import type { I18nKey } from "@/i18n/da";

/** Crockford base32 without 0/O/1/I/L/U look-alikes */
export const INVITE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";

export type Household = typeof households.$inferSelect;

function newInviteCode(): string {
  let code = "";
  for (let i = 0; i < 8; i++) code += INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)];
  return code;
}

/** what a person types: "k7qx-m2pa " → "K7QXM2PA" */
export function normaliseCode(input: string): string {
  return input.toUpperCase().replace(/[^0-9A-Z]/g, "");
}

export function formatInviteCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

export function getMembership(userId: string): { householdId: string } | null {
  return getDb().select({ householdId: members.householdId }).from(members).where(eq(members.userId, userId)).get() ?? null;
}

export function getHousehold(householdId: string): Household | null {
  return getDb().select().from(households).where(eq(households.id, householdId)).get() ?? null;
}

export function findHouseholdByCode(code: string): Household | null {
  const normalised = normaliseCode(code);
  if (normalised.length !== 8) return null;
  return getDb().select().from(households).where(eq(households.inviteCode, normalised)).get() ?? null;
}

export async function createHousehold(
  userId: string,
  input: { name: string },
): Promise<{ ok: true; household: Household } | { ok: false; error: I18nKey }> {
  const name = input.name.trim();
  if (!name) return { ok: false, error: "household.nameRequired" };
  const db = getDb();
  return db.transaction((tx) => {
    if (tx.select().from(members).where(eq(members.userId, userId)).get()) {
      return { ok: false as const, error: "household.alreadyMember" as const };
    }
    const household = tx.insert(households).values({ name, inviteCode: newInviteCode() }).returning().get();
    tx.insert(members).values({ userId, householdId: household.id }).run();
    return { ok: true as const, household };
  });
}

export async function joinHousehold(
  userId: string,
  code: string,
): Promise<{ ok: true; householdId: string } | { ok: false; error: I18nKey }> {
  if (getMembership(userId)) return { ok: false, error: "household.alreadyMember" };
  const household = findHouseholdByCode(code);
  if (!household) return { ok: false, error: "household.invalidCode" };
  try {
    getDb().insert(members).values({ userId, householdId: household.id }).run();
  } catch {
    return { ok: false, error: "household.alreadyMember" };
  }
  return { ok: true, householdId: household.id };
}

export function regenerateInvite(householdId: string): string {
  const code = newInviteCode();
  getDb().update(households).set({ inviteCode: code }).where(eq(households.id, householdId)).run();
  return code;
}

export function updateSettings(
  householdId: string,
  input: { householdSize: number; weekStart: number },
): { ok: true } | { ok: false; error: I18nKey } {
  const { householdSize, weekStart } = input;
  if (!Number.isInteger(householdSize) || householdSize < 1 || householdSize > 50) {
    return { ok: false, error: "settings.invalidSize" };
  }
  if (!Number.isInteger(weekStart) || weekStart < 1 || weekStart > 7) {
    return { ok: false, error: "common.error" };
  }
  getDb().update(households).set({ householdSize, weekStart }).where(eq(households.id, householdId)).run();
  return { ok: true };
}

export function listMembers(householdId: string): { userId: string; username: string; displayName: string }[] {
  return getDb()
    .select({ userId: users.id, username: users.username, displayName: users.displayName })
    .from(members)
    .innerJoin(users, eq(users.id, members.userId))
    .where(eq(members.householdId, householdId))
    .orderBy(asc(members.joinedAt), asc(users.displayName))
    .all();
}
