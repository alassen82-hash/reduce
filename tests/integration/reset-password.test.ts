import { describe, expect, it } from "vitest";
import { authenticate, createAccount, resetPassword } from "@/server/accounts";
import { createSession, validateSession } from "@/server/sessions";

describe("resetPassword (AC-1c)", () => {
  it("sets a new password and ends existing sessions", async () => {
    const res = await createAccount({ username: "jonas", displayName: "Jonas", password: "gammelkode1" });
    if (!res.ok) throw new Error();
    const token = createSession(res.userId);
    expect(await resetPassword("Jonas", "nykode1234")).toEqual({ ok: true });
    expect(validateSession(token)).toBeNull();
    expect((await authenticate("jonas", "nykode1234")).ok).toBe(true);
    expect((await authenticate("jonas", "gammelkode1")).ok).toBe(false);
  });

  it("fails cleanly for an unknown username", async () => {
    expect(await resetPassword("ingen", "nykode1234")).toEqual({ ok: false, error: "unknown-user" });
  });

  it("enforces the password rules", async () => {
    await createAccount({ username: "ida", displayName: "Ida", password: "gammelkode1" });
    expect(await resetPassword("ida", "kort")).toEqual({ ok: false, error: "auth.passwordRules" });
  });
});
