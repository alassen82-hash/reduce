import { describe, expect, it } from "vitest";
import {
  createHousehold, getMembership, joinHousehold, regenerateInvite, findHouseholdByCode, INVITE_ALPHABET,
} from "@/server/households";
import { seedUser } from "./helpers";

describe("households (AC-3 – AC-7)", () => {
  it("creates a household with the creator as first member and an invite code (AC-3)", async () => {
    const u = await seedUser();
    const res = await createHousehold(u.userId, { name: "Familien Holm" });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.household.name).toBe("Familien Holm");
    expect(res.household.inviteCode).toMatch(new RegExp(`^[${INVITE_ALPHABET}]{8}$`));
    expect(res.household.householdSize).toBe(2);
    expect(res.household.weekStart).toBe(1);
    expect(getMembership(u.userId)?.householdId).toBe(res.household.id);
  });

  it("requires a name", async () => {
    const u = await seedUser();
    expect(await createHousehold(u.userId, { name: "  " })).toEqual({ ok: false, error: "household.nameRequired" });
  });

  it("refuses to create a second household for a member", async () => {
    const u = await seedUser();
    await createHousehold(u.userId, { name: "A" });
    expect(await createHousehold(u.userId, { name: "B" })).toEqual({ ok: false, error: "household.alreadyMember" });
  });

  it("joins with a valid code, ignoring case, dashes and spaces (AC-4)", async () => {
    const a = await seedUser();
    const b = await seedUser();
    const h = await createHousehold(a.userId, { name: "Holm" });
    if (!h.ok) throw new Error();
    const code = h.household.inviteCode;
    const typed = `${code.slice(0, 4).toLowerCase()}-${code.slice(4)} `;
    expect(await joinHousehold(b.userId, typed)).toEqual({ ok: true, householdId: h.household.id });
    expect(getMembership(b.userId)?.householdId).toBe(h.household.id);
  });

  it("refuses an invalid code (AC-5)", async () => {
    const b = await seedUser();
    expect(await joinHousehold(b.userId, "ZZZZZZZZ")).toEqual({ ok: false, error: "household.invalidCode" });
    expect(getMembership(b.userId)).toBeNull();
  });

  it("refuses an already-member (AC-6)", async () => {
    const a = await seedUser();
    const b = await seedUser();
    const h1 = await createHousehold(a.userId, { name: "A" });
    await createHousehold(b.userId, { name: "B" });
    if (!h1.ok) throw new Error();
    expect(await joinHousehold(b.userId, h1.household.inviteCode)).toEqual({ ok: false, error: "household.alreadyMember" });
  });

  it("regenerating invalidates the old code (AC-7)", async () => {
    const a = await seedUser();
    const b = await seedUser();
    const h = await createHousehold(a.userId, { name: "A" });
    if (!h.ok) throw new Error();
    const old = h.household.inviteCode;
    const fresh = regenerateInvite(h.household.id);
    expect(fresh).not.toBe(old);
    expect(findHouseholdByCode(old)).toBeNull();
    expect(await joinHousehold(b.userId, old)).toEqual({ ok: false, error: "household.invalidCode" });
    expect((await joinHousehold(b.userId, fresh)).ok).toBe(true);
  });

  it("codes have no expiry (AC-7)", async () => {
    const a = await seedUser();
    const h = await createHousehold(a.userId, { name: "A" });
    if (!h.ok) throw new Error();
    expect(findHouseholdByCode(h.household.inviteCode)?.id).toBe(h.household.id);
  });
});
