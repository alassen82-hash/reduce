import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { deleteRecipe, getRecipe, listRecipes, saveRecipe, updateRecipe } from "@/server/recipes";
import { getDb } from "@/server/db/client";
import { plannedDinners, recipes } from "@/server/db/schema";
import { seedMember } from "./helpers";

const input = (over: Record<string, unknown> = {}) => ({
  title: "Lasagne",
  servings: 4,
  lines: [
    { raw: "500 g hakket oksekød" },
    { qty: 2, unit: "fed", item: "hvidløg", note: "presset" },
    { raw: "Til saucen:" },
    { raw: "   " },
  ],
  sourceUrl: "https://mad.test/lasagne",
  ...over,
});

function plan(householdId: string, date: string, recipeId: string) {
  getDb().insert(plannedDinners).values({ householdId, date, recipeId, servings: 4 }).run();
}

describe("saveRecipe (AC-15 – AC-18)", () => {
  it("saves the recipe as edited, re-parsing text lines and keeping unparsed text", async () => {
    const m = await seedMember();
    const res = saveRecipe(m.householdId, m.userId, input());
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const r = getRecipe(m.householdId, res.id)!;
    expect(r.title).toBe("Lasagne");
    expect(r.servings).toBe(4);
    expect(r.sourceUrl).toBe("https://mad.test/lasagne");
    expect(r.ingredients).toHaveLength(3); // the blank line is dropped
    expect(r.ingredients[0]).toMatchObject({ parsed: true, qty: 500, unit: "g", item: "hakket oksekød" });
    expect(r.ingredients[1]).toMatchObject({ parsed: true, qty: 2, unit: "fed", item: "hvidløg", note: "presset", raw: "2 fed hvidløg, presset" });
    expect(r.ingredients[2]).toMatchObject({ parsed: false, raw: "Til saucen:", item: null });
  });

  it.each([[0], [-1], [2.5], [null], ["fire"], [undefined]])("blocks saving with servings %j (AC-17)", async (servings) => {
    const m = await seedMember();
    const res = saveRecipe(m.householdId, m.userId, input({ servings }));
    expect(res).toEqual({ ok: false, errors: { servings: "review.servingsRequired" } });
    expect(listRecipes(m.householdId)).toEqual([]);
  });

  it("requires a title and at least one line", async () => {
    const m = await seedMember();
    expect(saveRecipe(m.householdId, m.userId, input({ title: " " }))).toEqual({ ok: false, errors: { title: "review.titleRequired" } });
    expect(saveRecipe(m.householdId, m.userId, input({ lines: [{ raw: "" }] }))).toEqual({ ok: false, errors: { lines: "review.linesRequired" } });
  });

  it("normalises unit synonyms and rejects an unknown unit by re-parsing the text", async () => {
    const m = await seedMember();
    const res = saveRecipe(m.householdId, m.userId, input({ lines: [{ qty: 1, unit: "Spsk.", item: "olie" }, { qty: 2, unit: "skefuld", item: "sukker" }] }));
    if (!res.ok) throw new Error(JSON.stringify(res));
    const [a, b] = getRecipe(m.householdId, res.id)!.ingredients;
    expect(a).toMatchObject({ unit: "spsk", item: "olie" });
    expect(b).toMatchObject({ raw: "2 skefuld sukker" });
  });

  it("refuses a photo from another household (AC-8)", async () => {
    const a = await seedMember();
    const b = await seedMember();
    const res = saveRecipe(a.householdId, a.userId, input({ sourceUrl: null, sourcePhoto: `${b.householdId}/0f8e4c1a-2b3c-4d5e-8f90-123456789abc.jpg` }));
    expect(res.ok).toBe(false);
  });

  it("lists and searches the household's recipes only", async () => {
    const a = await seedMember();
    const b = await seedMember();
    saveRecipe(a.householdId, a.userId, input({ title: "Lasagne" }));
    saveRecipe(a.householdId, a.userId, input({ title: "Kylling i karry" }));
    saveRecipe(b.householdId, b.userId, input({ title: "Hemmelig suppe" }));
    expect(listRecipes(a.householdId).map((r) => r.title)).toEqual(["Kylling i karry", "Lasagne"]);
    expect(listRecipes(a.householdId, "KARRY").map((r) => r.title)).toEqual(["Kylling i karry"]);
    expect(listRecipes(a.householdId, "suppe")).toEqual([]);
  });
});

describe("updateRecipe (AC-20)", () => {
  it("replaces title, servings and lines, keeps the source and bumps updated_at", async () => {
    const m = await seedMember();
    const res = saveRecipe(m.householdId, m.userId, input());
    if (!res.ok) throw new Error();
    const before = getDb().select().from(recipes).where(eq(recipes.id, res.id)).get()!;
    await new Promise((r) => setTimeout(r, 5));
    expect(updateRecipe(m.householdId, res.id, { title: "Lasagne 2", servings: 6, lines: [{ raw: "1 kg kartofler" }] })).toEqual({ ok: true });
    const r = getRecipe(m.householdId, res.id)!;
    expect(r).toMatchObject({ title: "Lasagne 2", servings: 6, sourceUrl: "https://mad.test/lasagne" });
    expect(r.ingredients.map((l) => l.raw)).toEqual(["1 kg kartofler"]);
    expect(r.updatedAt).toBeGreaterThan(before.updatedAt);
  });

  it("can't touch another household's recipe", async () => {
    const a = await seedMember();
    const b = await seedMember();
    const res = saveRecipe(a.householdId, a.userId, input());
    if (!res.ok) throw new Error();
    expect(updateRecipe(b.householdId, res.id, input({ title: "Hacket" }))).toEqual({ ok: false, notFound: true });
    expect(getRecipe(b.householdId, res.id)).toBeNull();
    expect(getRecipe(a.householdId, res.id)!.title).toBe("Lasagne");
  });
});

describe("deleteRecipe (AC-25)", () => {
  it("deletes an unused recipe straight away", async () => {
    const m = await seedMember();
    const res = saveRecipe(m.householdId, m.userId, input());
    if (!res.ok) throw new Error();
    expect(deleteRecipe(m.householdId, res.id, false)).toEqual({ ok: true });
    expect(getRecipe(m.householdId, res.id)).toBeNull();
  });

  it("returns the planned dates without confirm, and clears the slots with confirm", async () => {
    const m = await seedMember();
    const res = saveRecipe(m.householdId, m.userId, input());
    if (!res.ok) throw new Error();
    plan(m.householdId, "2026-12-18", res.id);
    plan(m.householdId, "2026-12-16", res.id);
    expect(deleteRecipe(m.householdId, res.id, false)).toEqual({ ok: false, needsConfirm: true, dates: ["2026-12-16", "2026-12-18"] });
    expect(getRecipe(m.householdId, res.id)).not.toBeNull();
    expect(deleteRecipe(m.householdId, res.id, true)).toEqual({ ok: true });
    expect(getRecipe(m.householdId, res.id)).toBeNull();
    expect(getDb().select().from(plannedDinners).all()).toEqual([]);
  });

  it("can't delete another household's recipe", async () => {
    const a = await seedMember();
    const b = await seedMember();
    const res = saveRecipe(a.householdId, a.userId, input());
    if (!res.ok) throw new Error();
    expect(deleteRecipe(b.householdId, res.id, true)).toEqual({ ok: false, notFound: true });
    expect(getRecipe(a.householdId, res.id)).not.toBeNull();
  });
});
