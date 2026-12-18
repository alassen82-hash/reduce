import "server-only";
import { and, eq, gte, lte } from "drizzle-orm";
import { getDb } from "./db/client";
import { households, plannedDinners, recipes } from "./db/schema";
import { addDays, isIsoDate, weekDates } from "@/domain/weeks";
import type { I18nKey } from "@/i18n/da";

export type PlannedDay = {
  date: string;
  dinner: { id: string; recipeId: string; title: string; servings: number } | null;
};

/** The 7 dates starting at `start` with their dinners (AC-21). */
export function getWeek(householdId: string, start: string): PlannedDay[] {
  const end = addDays(start, 6);
  const rows = getDb()
    .select({ id: plannedDinners.id, date: plannedDinners.date, recipeId: plannedDinners.recipeId, servings: plannedDinners.servings, title: recipes.title })
    .from(plannedDinners)
    .innerJoin(recipes, eq(recipes.id, plannedDinners.recipeId))
    .where(and(eq(plannedDinners.householdId, householdId), gte(plannedDinners.date, start), lte(plannedDinners.date, end)))
    .all();
  const byDate = new Map(rows.map((r) => [r.date, r]));
  return weekDates(start).map((date) => {
    const r = byDate.get(date);
    return { date, dinner: r ? { id: r.id, recipeId: r.recipeId, title: r.title, servings: r.servings } : null };
  });
}

export function setDinner(
  householdId: string,
  input: { date: string; recipeId: string; servings?: number | null },
): { ok: true } | { ok: false; error: I18nKey } {
  if (typeof input.date !== "string" || !isIsoDate(input.date)) return { ok: false, error: "common.error" };
  const db = getDb();
  const recipe = db
    .select({ id: recipes.id })
    .from(recipes)
    .where(and(eq(recipes.id, String(input.recipeId)), eq(recipes.householdId, householdId)))
    .get();
  if (!recipe) return { ok: false, error: "recipes.notFound" };

  let servings = input.servings;
  if (servings === undefined || servings === null) {
    servings = db.select({ size: households.householdSize }).from(households).where(eq(households.id, householdId)).get()?.size ?? 2;
  }
  if (!Number.isInteger(servings) || servings < 1 || servings > 100) return { ok: false, error: "review.servingsRequired" };

  db.insert(plannedDinners)
    .values({ householdId, date: input.date, recipeId: recipe.id, servings })
    .onConflictDoUpdate({ target: [plannedDinners.householdId, plannedDinners.date], set: { recipeId: recipe.id, servings } })
    .run();
  return { ok: true };
}

export function clearDinner(householdId: string, date: string): { ok: true } {
  getDb()
    .delete(plannedDinners)
    .where(and(eq(plannedDinners.householdId, householdId), eq(plannedDinners.date, String(date))))
    .run();
  return { ok: true };
}
