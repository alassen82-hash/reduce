import { describe, expect, it } from "vitest";
import { clearDinner, getWeek, setDinner } from "@/server/plan";
import { saveRecipe } from "@/server/recipes";
import { updateSettings } from "@/server/households";
import { seedMember } from "./helpers";

async function memberWithRecipe(title = "Lasagne") {
  const m = await seedMember();
  const r = saveRecipe(m.householdId, m.userId, { title, servings: 4, lines: [{ raw: "500 g hakket oksekød" }] });
  if (!r.ok) throw new Error();
  return { ...m, recipeId: r.id };
}

describe("meal plan (AC-21 – AC-24, AC-45)", () => {
  it("returns 7 dates from the household's week start (AC-21)", async () => {
    const m = await seedMember();
    const week = getWeek(m.householdId, "2026-12-14"); // a Monday
    expect(week.map((d) => d.date)).toEqual([
      "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20",
    ]);
    expect(week.every((d) => d.dinner === null)).toBe(true);
  });

  it("assigns a recipe with the household size as default servings (AC-22)", async () => {
    const m = await memberWithRecipe();
    updateSettings(m.householdId, { householdSize: 3, weekStart: 1 });
    expect(setDinner(m.householdId, { date: "2026-12-16", recipeId: m.recipeId })).toEqual({ ok: true });
    const wed = getWeek(m.householdId, "2026-12-14")[2]!;
    expect(wed.dinner).toMatchObject({ recipeId: m.recipeId, title: "Lasagne", servings: 3 });
  });

  it("lets the member override servings, and replaces an existing dinner (AC-22, AC-23)", async () => {
    const m = await memberWithRecipe();
    const other = saveRecipe(m.householdId, m.userId, { title: "Suppe", servings: 2, lines: [{ raw: "1 l bouillon" }] });
    if (!other.ok) throw new Error();
    setDinner(m.householdId, { date: "2026-12-16", recipeId: m.recipeId, servings: 6 });
    expect(getWeek(m.householdId, "2026-12-14")[2]!.dinner?.servings).toBe(6);
    setDinner(m.householdId, { date: "2026-12-16", recipeId: other.id, servings: 2 });
    const week = getWeek(m.householdId, "2026-12-14");
    expect(week[2]!.dinner).toMatchObject({ title: "Suppe", servings: 2 });
    expect(week.filter((d) => d.dinner)).toHaveLength(1);
  });

  it("clears a slot (AC-24)", async () => {
    const m = await memberWithRecipe();
    setDinner(m.householdId, { date: "2026-12-16", recipeId: m.recipeId });
    expect(clearDinner(m.householdId, "2026-12-16")).toEqual({ ok: true });
    expect(getWeek(m.householdId, "2026-12-14")[2]!.dinner).toBeNull();
  });

  it("keeps dinners on their dates when the week start changes (AC-45)", async () => {
    const m = await memberWithRecipe();
    setDinner(m.householdId, { date: "2026-12-16", recipeId: m.recipeId }); // Wednesday
    updateSettings(m.householdId, { householdSize: 2, weekStart: 7 }); // weeks now start on Sunday
    const week = getWeek(m.householdId, "2026-12-13"); // Sunday
    expect(week[0]!.date).toBe("2026-12-13");
    expect(week.find((d) => d.date === "2026-12-16")!.dinner?.title).toBe("Lasagne");
  });

  it.each([
    [{ date: "2026-02-30" }],
    [{ date: "16-12-2026" }],
    [{ servings: 0 }],
    [{ servings: 1.5 }],
    [{ recipeId: "00000000-0000-4000-8000-000000000000" }],
  ])("rejects invalid input %j", async (override) => {
    const m = await memberWithRecipe();
    const res = setDinner(m.householdId, { date: "2026-12-16", recipeId: m.recipeId, ...override });
    expect(res.ok).toBe(false);
    expect(getWeek(m.householdId, "2026-12-14").every((d) => d.dinner === null)).toBe(true);
  });

  it("refuses another household's recipe, and never shows another household's plan (AC-8)", async () => {
    const a = await memberWithRecipe("A's lasagne");
    const b = await memberWithRecipe("B's suppe");
    expect(setDinner(a.householdId, { date: "2026-12-16", recipeId: b.recipeId }).ok).toBe(false);
    setDinner(b.householdId, { date: "2026-12-16", recipeId: b.recipeId });
    expect(getWeek(a.householdId, "2026-12-14").every((d) => d.dinner === null)).toBe(true);
    clearDinner(a.householdId, "2026-12-16");
    expect(getWeek(b.householdId, "2026-12-14")[2]!.dinner?.title).toBe("B's suppe");
  });
});
