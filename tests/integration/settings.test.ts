import { describe, expect, it } from "vitest";
import { getHousehold, joinHousehold, listMembers, updateSettings } from "@/server/households";
import { seedMember, seedUser } from "./helpers";

describe("household settings (AC-10)", () => {
  it("updates household size and week start", async () => {
    const m = await seedMember();
    expect(updateSettings(m.householdId, { householdSize: 4, weekStart: 7 })).toEqual({ ok: true });
    expect(getHousehold(m.householdId)).toMatchObject({ householdSize: 4, weekStart: 7 });
  });

  it.each([
    [{ householdSize: 0, weekStart: 1 }],
    [{ householdSize: -2, weekStart: 1 }],
    [{ householdSize: 2.5, weekStart: 1 }],
    [{ householdSize: 2, weekStart: 0 }],
    [{ householdSize: 2, weekStart: 8 }],
  ])("rejects %j", async (input) => {
    const m = await seedMember();
    expect(updateSettings(m.householdId, input).ok).toBe(false);
    expect(getHousehold(m.householdId)).toMatchObject({ householdSize: 2, weekStart: 1 });
  });
});

describe("members list (AC-46)", () => {
  it("lists only this household's members with display name and username", async () => {
    const a = await seedMember("A");
    const b = await seedUser("b");
    await joinHousehold(b.userId, a.inviteCode);
    await seedMember("Other household");
    const members = listMembers(a.householdId);
    expect(members.map((m) => m.username).sort()).toEqual([a.username, b.username].sort());
    expect(members[0]).toHaveProperty("displayName");
    expect(members[0]).not.toHaveProperty("passwordHash");
  });
});
