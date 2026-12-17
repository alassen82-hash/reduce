import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getUser } from "./accounts";
import { getHousehold, getMembership, type Household } from "./households";
import { createSession, deleteSession, SESSION_COOKIE, SESSION_TTL_MS, validateSession } from "./sessions";

export type CurrentUser = { id: string; username: string; displayName: string };
export type MemberContext = { user: CurrentUser; householdId: string; household: Household };

/** Signed-in user for this request, or null. Deduplicated per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = validateSession(token);
  if (!session) return null;
  return getUser(session.userId);
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Signed-in member of a household; otherwise redirect to sign-in or onboarding. */
export async function requireMember(): Promise<MemberContext> {
  const user = await requireUser();
  const membership = getMembership(user.id);
  if (!membership) redirect("/onboarding");
  const household = getHousehold(membership.householdId);
  if (!household) redirect("/onboarding");
  return { user, householdId: membership.householdId, household };
}

/**
 * The app is reached either on the PC itself (http://127.0.0.1) or through
 * `tailscale serve` over HTTPS. Mark the cookie Secure unless it's plain localhost.
 */
async function isSecureRequest(): Promise<boolean> {
  const h = await headers();
  if (h.get("x-forwarded-proto") === "https") return true;
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").toLowerCase();
  return !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
}

export async function startSession(userId: string): Promise<void> {
  const token = createSession(userId);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: await isSecureRequest(),
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) deleteSession(token);
  jar.delete(SESSION_COOKIE);
}

/** Only allow same-site relative redirect targets like "/join/ABCD1234". */
export function safeNext(next: unknown): string | null {
  if (typeof next !== "string") return null;
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return null;
  return next;
}
