import { describe, expect, it } from "vitest";
import { generateList, getList } from "@/server/lists";
import {
  addManualItem, addStaple, deleteItem, listStaples, removeStaple, restoreStapleItem, setAisle, toggleItem,
} from "@/server/list-items";
import { saveRecipe } from "@/server/recipes";
import { setDinner } from "@/server/plan";
import { seedMember } from "./helpers";

const WEEK = "2026-12-14";

async function withList() {
  const m = await seedMember();
  const a = saveRecipe(m.householdId, m.userId, { title: "Lasagne", servings: 4, lines: [{ raw: "500 g hakket oksekød" }, { raw: "1 løg" }, { raw: "salt" }] });
  const b = saveRecipe(m.householdId, m.userId, { title: "Suppe", servings: 4, lines: [{ raw: "2 løg" }] });
  if (!a.ok || !b.ok) throw new Error();
  setDinner(m.householdId, { date: "2026-12-14", recipeId: a.id, servings: 4 });
  setDinner(m.householdId, { date: "2026-12-15", recipeId: b.id, servings: 4 });
  generateList(m.householdId, WEEK);
  const list = getList(m.householdId, WEEK)!;
  const item = (name: string) => getList(m.householdId, WEEK)!.items.find((i) => i.displayName === name)!;
  return { ...m, list, item };
}

describe("list items (AC-34, AC-37 – AC-41, AC-47)", () => {
  it("toggles checked and saves it (AC-37)", async () => {
    const m = await withList();
    expect(toggleItem(m.householdId, m.item("Løg").id)).toEqual({ ok: true, checked: true });
    expect(m.item("Løg").checked).toBe(true);
    expect(toggleItem(m.householdId, m.item("Løg").id)).toEqual({ ok: true, checked: false });
    expect(m.item("Løg").checked).toBe(false);
  });

  it("adds a manual item as its own line with aisle from the lookup (AC-38)", async () => {
    const m = await withList();
    expect(addManualItem(m.householdId, m.list.id, "2 løg").ok).toBe(true);
    expect(addManualItem(m.householdId, m.list.id, "Køkkenrulle").ok).toBe(true);
    const items = getList(m.householdId, WEEK)!.items;
    const loeg = items.filter((i) => i.displayName === "Løg");
    expect(loeg).toHaveLength(2); // not merged with the recipe line
    expect(loeg.find((i) => i.source === "manual")).toMatchObject({ displayQty: "2", unit: "stk", aisle: "produce" });
    expect(items.find((i) => i.displayName === "Køkkenrulle")).toMatchObject({ source: "manual", displayQty: null, aisle: "other" });
    expect(addManualItem(m.householdId, m.list.id, "   ").ok).toBe(false);
  });

  it("deletes an item (AC-39)", async () => {
    const m = await withList();
    expect(deleteItem(m.householdId, m.item("Løg").id)).toEqual({ ok: true });
    expect(getList(m.householdId, WEEK)!.items.find((i) => i.displayName === "Løg")).toBeUndefined();
  });

  it("saves an aisle change, moves the item now, and uses it next time (AC-34)", async () => {
    const m = await withList();
    setAisle(m.householdId, { itemKey: "løg", aisle: "pantry" });
    expect(m.item("Løg").aisle).toBe("pantry");
    expect(getList(m.householdId, WEEK)!.stale).toBe(false); // applied in place
    generateList(m.householdId, WEEK);
    expect(m.item("Løg").aisle).toBe("pantry");
    expect(setAisle(m.householdId, { itemKey: "løg", aisle: "garage" }).ok).toBe(false);
  });

  it("marks and unmarks staples, applied on the next generation (AC-40, AC-41)", async () => {
    const m = await withList();
    addStaple(m.householdId, { itemKey: "salt", displayName: "Salt" });
    expect(listStaples(m.householdId)).toEqual([{ itemKey: "salt", displayName: "Salt" }]);
    expect(m.item("Salt").isStaple).toBe(true); // moved to "Haves altid" right away
    generateList(m.householdId, WEEK);
    expect(m.item("Salt").isStaple).toBe(true);

    removeStaple(m.householdId, "salt");
    expect(listStaples(m.householdId)).toEqual([]);
    generateList(m.householdId, WEEK);
    expect(m.item("Salt").isStaple).toBe(false);
  });

  it("adds a staple back to this week's list without removing it from the staples (AC-40)", async () => {
    const m = await withList();
    addStaple(m.householdId, { itemKey: "salt", displayName: "Salt" });
    expect(restoreStapleItem(m.householdId, m.item("Salt").id)).toEqual({ ok: true });
    expect(m.item("Salt").isStaple).toBe(false);
    expect(listStaples(m.householdId)).toHaveLength(1);
  });

  it("returns the recipes an item comes from (AC-47)", async () => {
    const m = await withList();
    expect(m.item("Løg").sources).toEqual(["Lasagne", "Suppe"]);
    expect(m.item("Hakket oksekød").sources).toEqual(["Lasagne"]);
  });

  it("can't change another household's items (AC-8)", async () => {
    const a = await withList();
    const b = await seedMember();
    const id = a.item("Løg").id;
    expect(toggleItem(b.householdId, id).ok).toBe(false);
    expect(deleteItem(b.householdId, id).ok).toBe(false);
    expect(restoreStapleItem(b.householdId, id).ok).toBe(false);
    expect(addManualItem(b.householdId, a.list.id, "snyd").ok).toBe(false);
    expect(a.item("Løg").checked).toBe(false);
    expect(getList(a.householdId, WEEK)!.items.some((i) => i.displayName === "Snyd")).toBe(false);
  });
});
