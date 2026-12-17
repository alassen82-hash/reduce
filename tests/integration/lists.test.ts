import { describe, expect, it } from "vitest";
import { generateList, getList, listLists } from "@/server/lists";
import { addManualItem, addStaple, setAisle, toggleItem } from "@/server/list-items";
import { saveRecipe, updateRecipe } from "@/server/recipes";
import { setDinner, clearDinner } from "@/server/plan";
import { updateSettings } from "@/server/households";
import { seedMember } from "./helpers";

const WEEK = "2026-12-14"; // Monday

async function setup() {
  const m = await seedMember();
  const recipe = (title: string, servings: number, lines: string[]) => {
    const r = saveRecipe(m.householdId, m.userId, { title, servings, lines: lines.map((raw) => ({ raw })) });
    if (!r.ok) throw new Error(JSON.stringify(r));
    return r.id;
  };
  return { ...m, recipe };
}

const find = <T extends { displayName: string }>(items: T[], name: string) => items.find((i) => i.displayName === name);

describe("generateList (AC-26 – AC-36, AC-40, AC-48)", () => {
  it("creates one list per (household, week start) with scaled, combined, rounded lines", async () => {
    const m = await setup();
    const lasagne = m.recipe("Lasagne", 4, ["500 g hakket oksekød", "2 løg, hakket", "1 dåse hakkede tomater", "3 dl mælk", "salt"]);
    const suppe = m.recipe("Suppe", 2, ["1 Løg", "2 gulerødder", "0,5 l mælk", "Til servering:"]);
    setDinner(m.householdId, { date: "2026-12-14", recipeId: lasagne, servings: 6 }); // × 1.5
    setDinner(m.householdId, { date: "2026-12-16", recipeId: suppe, servings: 2 }); // × 1
    setDinner(m.householdId, { date: "2026-12-18", recipeId: lasagne, servings: 2 }); // × 0.5

    const res = generateList(m.householdId, WEEK);
    expect(res.ok).toBe(true);
    const list = getList(m.householdId, WEEK)!;
    expect(list.startDate).toBe(WEEK);
    expect(list.endDate).toBe("2026-12-20");
    expect(list.stale).toBe(false);

    const items = list.items;
    // 500 × 2 = 1000 g → shown as kg
    expect(find(items, "Hakket oksekød")).toMatchObject({ displayQty: "1", unit: "kg", aisle: "meat" });
    // løg: 2×1.5 + 1 + 2×0.5 = 5 stk, "Løg" and "løg" combined (AC-28)
    expect(find(items, "Løg")).toMatchObject({ displayQty: "5", unit: "stk", aisle: "produce", sources: ["Lasagne", "Suppe"] });
    // mælk: 3 dl × 2 + 0.5 l = 1.1 l
    expect(find(items, "Mælk")).toMatchObject({ displayQty: "1,1", unit: "l", aisle: "dairy" });
    // dåse: 1 × 2 = 2 → plural (AC-48)
    expect(find(items, "Hakkede tomater")).toMatchObject({ displayQty: "2", unit: "dåser" });
    // unparsed heading verbatim under "Andet" (AC-35)
    expect(find(items, "Til servering:")).toMatchObject({ source: "unparsed", aisle: "other", displayQty: null });
    expect(list.planHash).toMatch(/^[0-9a-f]{64}$/);

    // a second generate for the same week updates the same list
    generateList(m.householdId, WEEK);
    expect(listLists(m.householdId)).toHaveLength(1);
  });

  it("leaves staples out of the list and shows them separately (AC-40)", async () => {
    const m = await setup();
    const r = m.recipe("Pasta", 2, ["250 g pasta", "1 spsk olivenolie", "salt"]);
    setDinner(m.householdId, { date: "2026-12-15", recipeId: r, servings: 2 });
    addStaple(m.householdId, { itemKey: "salt", displayName: "Salt" });
    addStaple(m.householdId, { itemKey: "olivenolie", displayName: "Olivenolie" });
    generateList(m.householdId, WEEK);
    const list = getList(m.householdId, WEEK)!;
    expect(list.items.filter((i) => !i.isStaple).map((i) => i.displayName)).toEqual(["Pasta"]);
    expect(list.items.filter((i) => i.isStaple).map((i) => i.displayName).sort()).toEqual(["Olivenolie", "Salt"]);
  });

  it("applies aisle overrides (AC-34)", async () => {
    const m = await setup();
    const r = m.recipe("Pasta", 2, ["250 g pasta"]);
    setDinner(m.householdId, { date: "2026-12-15", recipeId: r, servings: 2 });
    setAisle(m.householdId, { itemKey: "pasta", aisle: "frozen" });
    generateList(m.householdId, WEEK);
    expect(find(getList(m.householdId, WEEK)!.items, "Pasta")?.aisle).toBe("frozen");
  });

  it("marks the list out of date when the plan, servings or a recipe changes (AC-36)", async () => {
    const m = await setup();
    const r = m.recipe("Pasta", 2, ["250 g pasta"]);
    setDinner(m.householdId, { date: "2026-12-15", recipeId: r, servings: 2 });
    generateList(m.householdId, WEEK);
    expect(getList(m.householdId, WEEK)!.stale).toBe(false);

    setDinner(m.householdId, { date: "2026-12-15", recipeId: r, servings: 4 });
    expect(getList(m.householdId, WEEK)!.stale).toBe(true);
    generateList(m.householdId, WEEK);
    expect(getList(m.householdId, WEEK)!.stale).toBe(false);

    updateRecipe(m.householdId, r, { title: "Pasta", servings: 2, lines: [{ raw: "300 g pasta" }] });
    expect(getList(m.householdId, WEEK)!.stale).toBe(true);
    generateList(m.householdId, WEEK);

    clearDinner(m.householdId, "2026-12-15");
    expect(getList(m.householdId, WEEK)!.stale).toBe(true);
  });

  it("regenerating keeps manual items and the checked state of items still on the list (AC-36)", async () => {
    const m = await setup();
    const a = m.recipe("Pasta", 2, ["250 g pasta", "1 løg"]);
    const b = m.recipe("Suppe", 2, ["2 gulerødder"]);
    setDinner(m.householdId, { date: "2026-12-15", recipeId: a, servings: 2 });
    setDinner(m.householdId, { date: "2026-12-16", recipeId: b, servings: 2 });
    generateList(m.householdId, WEEK);
    let list = getList(m.householdId, WEEK)!;
    toggleItem(m.householdId, find(list.items, "Pasta")!.id);
    toggleItem(m.householdId, find(list.items, "Gulerødder")!.id);
    addManualItem(m.householdId, list.id, "køkkenrulle");

    clearDinner(m.householdId, "2026-12-16"); // gulerødder disappear
    setDinner(m.householdId, { date: "2026-12-15", recipeId: a, servings: 4 }); // pasta doubles
    generateList(m.householdId, WEEK);
    list = getList(m.householdId, WEEK)!;
    expect(find(list.items, "Pasta")).toMatchObject({ checked: true, displayQty: "500", unit: "g" });
    expect(find(list.items, "Løg")?.checked).toBe(false);
    expect(find(list.items, "Gulerødder")).toBeUndefined();
    expect(find(list.items, "Køkkenrulle")).toMatchObject({ source: "manual" });
  });

  it("generates an empty list for a week without dinners", async () => {
    const m = await setup();
    expect(generateList(m.householdId, WEEK)).toMatchObject({ ok: true });
    expect(getList(m.householdId, WEEK)!.items).toEqual([]);
  });

  it("refuses a week start that isn't the household's first day", async () => {
    const m = await setup();
    expect(generateList(m.householdId, "2026-12-15").ok).toBe(false); // a Tuesday
    expect(generateList(m.householdId, "not-a-date").ok).toBe(false);
  });

  it("keeps old lists with their own ranges after the week start changes (AC-26, AC-45)", async () => {
    const m = await setup();
    const r = m.recipe("Pasta", 2, ["250 g pasta"]);
    setDinner(m.householdId, { date: "2026-12-16", recipeId: r, servings: 2 });
    generateList(m.householdId, WEEK);
    updateSettings(m.householdId, { householdSize: 2, weekStart: 7 });
    generateList(m.householdId, "2026-12-20"); // Sunday-start week
    const lists = listLists(m.householdId);
    expect(lists.map((l) => [l.startDate, l.endDate])).toEqual([
      ["2026-12-20", "2026-12-26"],
      ["2026-12-14", "2026-12-20"],
    ]);
    expect(getList(m.householdId, WEEK)!.items.map((i) => i.displayName)).toEqual(["Pasta"]);
  });

  it("never shows another household's lists (AC-8)", async () => {
    const a = await setup();
    const b = await setup();
    const r = a.recipe("Pasta", 2, ["250 g pasta"]);
    setDinner(a.householdId, { date: "2026-12-15", recipeId: r, servings: 2 });
    generateList(a.householdId, WEEK);
    expect(getList(b.householdId, WEEK)).toBeNull();
    expect(listLists(b.householdId)).toEqual([]);
  });
});
