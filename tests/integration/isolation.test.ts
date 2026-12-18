// AC-8: a member of household A can never read or change household B's data.
// Server Actions take the household id only from requireMember() and pass it to
// these functions, so calling every function as A with B's ids covers them.
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import * as schema from "@/server/db/schema";
import { deleteRecipe, getRecipe, getRecipesWithIngredients, listRecipes, plannedDatesFor, saveRecipe, updateRecipe } from "@/server/recipes";
import { clearDinner, getWeek, setDinner } from "@/server/plan";
import { generateList, getList, getListById, listLists } from "@/server/lists";
import {
  addManualItem, addStaple, deleteItem, listStaples, removeStaple, restoreStapleItem, setAisle, toggleItem,
} from "@/server/list-items";
import { getHousehold, listMembers, regenerateInvite, updateSettings } from "@/server/households";
import { importFromPhoto } from "@/import/import-recipe";
import { photoFile, servePhoto } from "@/server/photos";
import { seedMember } from "./helpers";

const WEEK = "2026-12-14";
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 7)]);

async function household(name: string) {
  const m = await seedMember(name);
  const photo = await importFromPhoto(m.householdId, JPEG, {
    fetchPage: async () => ({ ok: false, error: "network" }),
    extract: async () => ({ ok: true, recipe: { title: `${name} foto`, servings: 2, lines: ["1 æg"] } }),
  });
  if (!photo.ok) throw new Error("photo");
  const r = saveRecipe(m.householdId, m.userId, {
    title: `${name} lasagne`,
    servings: 4,
    lines: [{ raw: "500 g hakket oksekød" }, { raw: "salt" }],
    sourcePhoto: photo.draft.sourcePhoto,
  });
  if (!r.ok) throw new Error("recipe");
  setDinner(m.householdId, { date: "2026-12-15", recipeId: r.id });
  addStaple(m.householdId, { itemKey: "salt", displayName: "Salt" });
  setAisle(m.householdId, { itemKey: "hakket oksekød", aisle: "frozen" });
  generateList(m.householdId, WEEK);
  const list = getList(m.householdId, WEEK)!;
  return { ...m, recipeId: r.id, photo: photo.draft.sourcePhoto!, list, itemId: list.items[0]!.id };
}

/** A snapshot of everything stored for a household. */
function snapshot(householdId: string) {
  const db = getDb();
  const lists = db.select().from(schema.groceryLists).where(eq(schema.groceryLists.householdId, householdId)).all();
  return JSON.stringify({
    household: getHousehold(householdId),
    members: listMembers(householdId),
    recipes: listRecipes(householdId).map((r) => getRecipe(householdId, r.id)),
    week: getWeek(householdId, WEEK),
    lists,
    items: lists.map((l) => db.select().from(schema.groceryItems).where(eq(schema.groceryItems.listId, l.id)).all()),
    staples: listStaples(householdId),
    overrides: db.select().from(schema.aisleOverrides).where(eq(schema.aisleOverrides.householdId, householdId)).all(),
  });
}

describe("household isolation (AC-8)", () => {
  it("A can't read B's data", async () => {
    const a = await household("A");
    const b = await household("B");
    expect(getRecipe(a.householdId, b.recipeId)).toBeNull();
    expect(getRecipesWithIngredients(a.householdId, [b.recipeId]).size).toBe(0);
    expect(listRecipes(a.householdId).map((r) => r.title)).toEqual(["A lasagne"]);
    expect(plannedDatesFor(a.householdId, b.recipeId)).toEqual([]);
    expect(getWeek(a.householdId, WEEK).find((d) => d.dinner)?.dinner?.title).toBe("A lasagne");
    expect(getListById(a.householdId, b.list.id)).toBeNull();
    expect(listLists(a.householdId).map((l) => l.id)).toEqual([a.list.id]);
    expect(listMembers(a.householdId).map((m) => m.userId)).toEqual([a.userId]);
    expect(servePhoto(a.householdId, b.photo.split("/")).status).toBe(404);
    expect(photoFile(a.householdId, b.photo)).toBeNull();
  });

  it("A can't change B's data", async () => {
    const a = await household("A");
    const b = await household("B");
    const before = snapshot(b.householdId);

    expect(updateRecipe(a.householdId, b.recipeId, { title: "x", servings: 1, lines: [{ raw: "1 æg" }] }).ok).toBe(false);
    expect(deleteRecipe(a.householdId, b.recipeId, true).ok).toBe(false);
    expect(setDinner(a.householdId, { date: "2026-12-16", recipeId: b.recipeId }).ok).toBe(false);
    clearDinner(a.householdId, "2026-12-15");
    expect(toggleItem(a.householdId, b.itemId).ok).toBe(false);
    expect(deleteItem(a.householdId, b.itemId).ok).toBe(false);
    expect(restoreStapleItem(a.householdId, b.itemId).ok).toBe(false);
    expect(addManualItem(a.householdId, b.list.id, "snyd").ok).toBe(false);
    // household-wide settings of A only touch A's own lists
    setAisle(a.householdId, { itemKey: "hakket oksekød", aisle: "dairy" });
    removeStaple(a.householdId, "salt");
    addStaple(a.householdId, { itemKey: "hakket oksekød", displayName: "Hakket oksekød" });
    updateSettings(a.householdId, { householdSize: 9, weekStart: 3 });
    regenerateInvite(a.householdId);
    generateList(a.householdId, WEEK);
    // a recipe saved by A can't point at B's photo
    expect(saveRecipe(a.householdId, a.userId, { title: "x", servings: 2, lines: [{ raw: "1 æg" }], sourcePhoto: b.photo }).ok).toBe(false);

    expect(snapshot(b.householdId)).toBe(before);
  });
});
