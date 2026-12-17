import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { authenticate, createAccount, MAX_FAILED_ATTEMPTS } from "@/server/accounts";
import { createSession, deleteSession, validateSession, SESSION_TTL_MS } from "@/server/sessions";
import { getDb } from "@/server/db/client";
import { sessions, users } from "@/server/db/schema";

const good = { username: "mette", displayName: "Mette Holm", password: "hemmelig123" };

describe("createAccount (AC-1a)", () => {
  it("creates an account and stores only a hash", async () => {
    const res = await createAccount(good);
    expect(res.ok).toBe(true);
    const row = getDb().select().from(users).where(eq(users.username, "mette")).get();
    expect(row?.displayName).toBe("Mette Holm");
    expect(row?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(JSON.stringify(row)).not.toContain("hemmelig123");
  });

  it("rejects a username that is taken, regardless of case", async () => {
    await createAccount(good);
    const res = await createAccount({ ...good, username: "Mette" });
    expect(res).toEqual({ ok: false, errors: { username: "auth.usernameTaken" } });
  });

  it.each([
    [{ username: "ab" }, "username", "auth.usernameRules"],
    [{ username: "has space" }, "username", "auth.usernameRules"],
    [{ username: "x".repeat(33) }, "username", "auth.usernameRules"],
    [{ password: "kort" }, "password", "auth.passwordRules"],
    [{ displayName: "  " }, "displayName", "auth.displayNameRequired"],
  ])("validates %j", async (override, field, key) => {
    const res = await createAccount({ ...good, ...override });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors[field as keyof typeof res.errors]).toBe(key);
  });

  it("stores the username lowercased and trimmed", async () => {
    await createAccount({ ...good, username: "  Mette.H " });
    expect(getDb().select().from(users).get()?.username).toBe("mette.h");
  });
});

describe("authenticate (AC-1, AC-1b)", () => {
  it("accepts the right password, case-insensitive username", async () => {
    const created = await createAccount(good);
    const res = await authenticate("METTE", "hemmelig123");
    expect(res).toEqual({ ok: true, userId: created.ok ? created.userId : "" });
  });

  it("gives the same error for an unknown user and a wrong password", async () => {
    await createAccount(good);
    expect(await authenticate("nobody", "hemmelig123")).toEqual({ ok: false, error: "auth.invalidCredentials" });
    expect(await authenticate("mette", "forkert!!")).toEqual({ ok: false, error: "auth.invalidCredentials" });
  });

  it("throttles after 5 failures within 15 minutes, then allows again", async () => {
    await createAccount(good);
    const t0 = 1_000_000_000_000;
    for (let i = 0; i < MAX_FAILED_ATTEMPTS; i++) {
      expect((await authenticate("mette", "forkert!!", t0 + i)).ok).toBe(false);
    }
    // even the right password is refused while throttled
    expect(await authenticate("mette", "hemmelig123", t0 + 10)).toEqual({ ok: false, error: "auth.throttled" });
    // 15 minutes after the last failure it works again
    expect((await authenticate("mette", "hemmelig123", t0 + 15 * 60_000 + 10)).ok).toBe(true);
  });

  it("clears failed attempts after a successful sign-in", async () => {
    await createAccount(good);
    const t0 = 1_000_000_000_000;
    for (let i = 0; i < MAX_FAILED_ATTEMPTS - 1; i++) await authenticate("mette", "forkert!!", t0 + i);
    expect((await authenticate("mette", "hemmelig123", t0 + 10)).ok).toBe(true);
    expect((await authenticate("mette", "forkert!!", t0 + 11)).ok).toBe(false);
    expect((await authenticate("mette", "hemmelig123", t0 + 12)).ok).toBe(true);
  });
});

describe("sessions (AC-2)", () => {
  it("creates a session whose token is not stored, and validates it", async () => {
    const res = await createAccount(good);
    if (!res.ok) throw new Error();
    const token = createSession(res.userId);
    expect(token).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    const rows = getDb().select().from(sessions).all();
    expect(rows).toHaveLength(1);
    expect(rows[0].id).not.toBe(token);
    expect(validateSession(token)?.userId).toBe(res.userId);
    expect(validateSession("not-a-token")).toBeNull();
  });

  it("supports several devices at once", async () => {
    const res = await createAccount(good);
    if (!res.ok) throw new Error();
    const phone = createSession(res.userId);
    const pc = createSession(res.userId);
    expect(validateSession(phone)?.userId).toBe(res.userId);
    expect(validateSession(pc)?.userId).toBe(res.userId);
  });

  it("expires after 30 days without use and slides on use", async () => {
    const res = await createAccount(good);
    if (!res.ok) throw new Error();
    const t0 = Date.now();
    const token = createSession(res.userId, t0);
    expect(validateSession(token, t0 + SESSION_TTL_MS - 1000)).not.toBeNull(); // slides
    expect(validateSession(token, t0 + 2 * SESSION_TTL_MS - 2000)).not.toBeNull();
    expect(validateSession(token, t0 + 4 * SESSION_TTL_MS)).toBeNull();
  });

  it("sign-out deletes the session", async () => {
    const res = await createAccount(good);
    if (!res.ok) throw new Error();
    const token = createSession(res.userId);
    deleteSession(token);
    expect(validateSession(token)).toBeNull();
  });
});
