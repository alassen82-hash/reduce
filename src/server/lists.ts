import "server-only";
import { and, asc, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { getDb } from "./db/client";
import { aisleOverrides, groceryItems, groceryLists, households, plannedDinners, staples } from "./db/schema";
import { getRecipesWithIngredients } from "./recipes";
import { buildGroceryList, sortLines, type GroceryLine, type PlannedDinner } from "@/domain/grocery";
import { mergeRegenerated, type ExistingItem } from "@/domain/regenerate";
import { planHash } from "@/domain/plan-hash";
import { addDays, isIsoDate, weekStart } from "@/domain/weeks";
import type { Aisle } from "@/domain/aisles";
import type { Dimension } from "@/domain/units";

export type ListItem = {
  id: string;
  source: "recipe" | "manual" | "unparsed";
  itemKey: string | null;
  displayName: string;
  qty: number | null;
  displayQty: string | null;
  unit: string | null;
  dimension: Dimension | null;
  aisle: Aisle;
  sources: string[];
  toTaste: boolean;
  isStaple: boolean;
  checked: boolean;
};

export type GroceryList = {
  id: string;
  startDate: string;
  endDate: string;
  planHash: string;
  generatedAt: number;
  stale: boolean;
  items: ListItem[];
};

type Inputs = { dinners: PlannedDinner[]; staples: Set<string>; overrides: Map<string, string>; hash: string };

/** Everything a list for [start, end] is generated from, and its fingerprint (AC-36). */
function gatherInputs(householdId: string, start: string, end: string): Inputs {
  const db = getDb();
  const planned = db
    .select()
    .from(plannedDinners)
    .where(and(eq(plannedDinners.householdId, householdId), gte(plannedDinners.date, start), lte(plannedDinners.date, end)))
    .orderBy(asc(plannedDinners.date))
    .all();
  const recipeMap = getRecipesWithIngredients(householdId, [...new Set(planned.map((p) => p.recipeId))]);
  const dinners: PlannedDinner[] = [];
  for (const p of planned) {
    const r = recipeMap.get(p.recipeId);
    if (!r) continue;
    dinners.push({
      date: p.date,
      servings: p.servings,
      recipe: {
        id: r.id,
        title: r.title,
        servings: r.servings,
        ingredients: r.ingredients.map((l) => ({ rawText: l.raw, parsed: l.parsed, qty: l.qty, unit: l.unit, itemName: l.item })),
      },
    });
  }
  const stapleRows = db.select({ key: staples.itemKey }).from(staples).where(eq(staples.householdId, householdId)).all();
  const overrideRows = db.select().from(aisleOverrides).where(eq(aisleOverrides.householdId, householdId)).all();
  const stapleSet = new Set(stapleRows.map((s) => s.key));
  const overrides = new Map(overrideRows.map((o) => [o.itemKey, o.aisle]));
  const hash = planHash({
    dinners: dinners.map((d) => ({
      date: d.date,
      recipeId: d.recipe.id,
      servings: d.servings,
      recipeUpdatedAt: String(recipeMap.get(d.recipe.id)!.updatedAt),
    })),
    staples: [...stapleSet],
    overrides: [...overrides.entries()],
  });
  return { dinners, staples: stapleSet, overrides, hash };
}

export function currentHash(householdId: string, start: string, end: string): string {
  return gatherInputs(householdId, start, end).hash;
}

function toItem(row: typeof groceryItems.$inferSelect): ListItem {
  let sources: string[] = [];
  try {
    sources = JSON.parse(row.sources);
  } catch {
    /* keep empty */
  }
  return {
    id: row.id,
    source: row.source,
    itemKey: row.itemKey,
    displayName: row.displayName,
    qty: row.qty,
    displayQty: row.displayQty,
    unit: row.unit,
    dimension: row.dimension as Dimension | null,
    aisle: row.aisle as Aisle,
    sources,
    toTaste: row.toTaste,
    isStaple: row.isStaple,
    checked: row.checked,
  };
}

function lineRow(listId: string, line: GroceryLine, extra: { checked: boolean; isStaple: boolean; position: number }) {
  return {
    listId,
    source: line.source,
    itemKey: line.itemKey,
    displayName: line.displayName,
    qty: line.qty,
    displayQty: line.displayQty,
    unit: line.unit,
    dimension: line.dimension,
    aisle: line.aisle,
    sources: JSON.stringify(line.sources),
    toTaste: line.toTaste,
    ...extra,
  };
}

/** Generates or regenerates the list for the week starting at `start` (AC-26 – AC-36, AC-40). */
export function generateList(householdId: string, start: string): { ok: true; listId: string } | { ok: false } {
  const db = getDb();
  const household = db.select().from(households).where(eq(households.id, householdId)).get();
  if (!household || !isIsoDate(start) || weekStart(start, household.weekStart) !== start) return { ok: false };
  const end = addDays(start, 6);
  const inputs = gatherInputs(householdId, start, end);
  const built = buildGroceryList({ dinners: inputs.dinners, staples: inputs.staples, overrides: inputs.overrides });

  return db.transaction((tx) => {
    let list = tx
      .select()
      .from(groceryLists)
      .where(and(eq(groceryLists.householdId, householdId), eq(groceryLists.startDate, start)))
      .get();
    let oldItems: ExistingItem[] = [];
    if (list) {
      oldItems = tx
        .select()
        .from(groceryItems)
        .where(eq(groceryItems.listId, list.id))
        .all()
        .map((r) => ({ id: r.id, source: r.source, itemKey: r.itemKey, dimension: r.dimension as Dimension | null, displayName: r.displayName, checked: r.checked }));
      tx.update(groceryLists).set({ endDate: end, planHash: inputs.hash, generatedAt: Date.now() }).where(eq(groceryLists.id, list.id)).run();
      tx.delete(groceryItems).where(and(eq(groceryItems.listId, list.id), sql`${groceryItems.source} <> 'manual'`)).run();
    } else {
      list = tx
        .insert(groceryLists)
        .values({ householdId, startDate: start, endDate: end, planHash: inputs.hash, generatedAt: Date.now() })
        .returning()
        .get();
    }
    // merge keeps input order: the staple lines come after the regular lines
    const merged = mergeRegenerated(oldItems, [...built.lines, ...built.staples]);
    const rows = merged.recipeItems.map((line, position) =>
      lineRow(list.id, line, { checked: line.checked, isStaple: position >= built.lines.length, position }),
    );
    if (rows.length) tx.insert(groceryItems).values(rows).run();
    return { ok: true as const, listId: list.id };
  });
}

function readList(householdId: string, list: typeof groceryLists.$inferSelect): GroceryList {
  const rows = getDb().select().from(groceryItems).where(eq(groceryItems.listId, list.id)).orderBy(asc(groceryItems.position)).all();
  return {
    id: list.id,
    startDate: list.startDate,
    endDate: list.endDate,
    planHash: list.planHash,
    generatedAt: list.generatedAt,
    stale: currentHash(householdId, list.startDate, list.endDate) !== list.planHash,
    items: sortLines(rows.map(toItem)),
  };
}

export function getList(householdId: string, start: string): GroceryList | null {
  const list = getDb()
    .select()
    .from(groceryLists)
    .where(and(eq(groceryLists.householdId, householdId), eq(groceryLists.startDate, start)))
    .get();
  return list ? readList(householdId, list) : null;
}

export function getListById(householdId: string, id: string): GroceryList | null {
  const list = getDb()
    .select()
    .from(groceryLists)
    .where(and(eq(groceryLists.householdId, householdId), eq(groceryLists.id, id)))
    .get();
  return list ? readList(householdId, list) : null;
}

/** All lists of the household, newest week first, with item counts (AC-26). */
export function listLists(householdId: string): { id: string; startDate: string; endDate: string; total: number; done: number }[] {
  const db = getDb();
  const lists = db.select().from(groceryLists).where(eq(groceryLists.householdId, householdId)).orderBy(desc(groceryLists.startDate)).all();
  if (!lists.length) return [];
  const counts = db
    .select({
      listId: groceryItems.listId,
      total: sql<number>`count(*)`,
      done: sql<number>`sum(case when ${groceryItems.checked} then 1 else 0 end)`,
    })
    .from(groceryItems)
    .where(and(inArray(groceryItems.listId, lists.map((l) => l.id)), eq(groceryItems.isStaple, false)))
    .groupBy(groceryItems.listId)
    .all();
  const byId = new Map(counts.map((c) => [c.listId, c]));
  return lists.map((l) => ({
    id: l.id,
    startDate: l.startDate,
    endDate: l.endDate,
    total: Number(byId.get(l.id)?.total ?? 0),
    done: Number(byId.get(l.id)?.done ?? 0),
  }));
}
