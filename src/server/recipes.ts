import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "./db/client";
import { plannedDinners, recipeIngredients, recipes } from "./db/schema";
import { isOwnPhotoPath } from "./photos";
import { normaliseLine, type DraftLine, type LineInput } from "@/domain/recipe-lines";
import type { I18nKey } from "@/i18n/da";

export type RecipeErrors = Partial<Record<"title" | "servings" | "lines" | "source", I18nKey>>;

export type RecipeSummary = {
  id: string;
  title: string;
  servings: number;
  sourceUrl: string | null;
  sourcePhoto: string | null;
};

export type RecipeDetail = RecipeSummary & { updatedAt: number; ingredients: (DraftLine & { id: string })[] };

const LineSchema = z.object({
  raw: z.string().max(500).nullish(),
  qty: z.union([z.number(), z.string().max(20)]).nullish(),
  unit: z.string().max(30).nullish(),
  item: z.string().max(200).nullish(),
  note: z.string().max(200).nullish(),
});

const InputSchema = z.object({
  title: z.string().max(200).catch(""),
  servings: z.unknown(),
  lines: z.array(LineSchema).max(200).catch([]),
  sourceUrl: z.string().max(2000).nullish(),
  sourcePhoto: z.string().max(200).nullish(),
});

type ValidRecipe = {
  title: string;
  servings: number;
  lines: DraftLine[];
  sourceUrl: string | null;
  sourcePhoto: string | null;
};

function validate(householdId: string, raw: unknown): { ok: true; value: ValidRecipe } | { ok: false; errors: RecipeErrors } {
  const parsed = InputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, errors: { title: "common.error" } };
  const input = parsed.data;
  const errors: RecipeErrors = {};

  const title = input.title.replace(/\s+/g, " ").trim();
  if (!title) errors.title = "review.titleRequired";

  const s = typeof input.servings === "string" ? Number(input.servings.trim()) : input.servings;
  const servings = typeof s === "number" && Number.isInteger(s) && s > 0 && s <= 100 ? s : null;
  if (servings === null) errors.servings = "review.servingsRequired";

  const lines = input.lines.map((l) => normaliseLine(l as LineInput)).filter((l): l is DraftLine => l !== null);
  if (lines.length === 0) errors.lines = "review.linesRequired";

  let sourceUrl: string | null = null;
  if (input.sourceUrl) {
    try {
      const u = new URL(input.sourceUrl);
      if (u.protocol === "http:" || u.protocol === "https:") sourceUrl = u.toString();
    } catch {
      /* ignore an invalid source link */
    }
  }
  const sourcePhoto = input.sourcePhoto || null;
  if (sourcePhoto && !isOwnPhotoPath(householdId, sourcePhoto)) errors.source = "common.error";

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { title, servings: servings!, lines, sourceUrl, sourcePhoto } };
}

function lineRows(recipeId: string, lines: DraftLine[]) {
  return lines.map((l, position) => ({
    recipeId,
    position,
    rawText: l.raw,
    parsed: l.parsed,
    qty: l.qty,
    qtyLow: l.qtyLow,
    unit: l.unit,
    itemName: l.item,
    note: l.note,
  }));
}

export function saveRecipe(
  householdId: string,
  userId: string,
  input: unknown,
): { ok: true; id: string } | { ok: false; errors: RecipeErrors } {
  const v = validate(householdId, input);
  if (!v.ok) return v;
  const { title, servings, lines, sourceUrl, sourcePhoto } = v.value;
  return getDb().transaction((tx) => {
    const row = tx
      .insert(recipes)
      .values({ householdId, title, servings, sourceUrl, sourcePhoto, createdBy: userId })
      .returning({ id: recipes.id })
      .get();
    tx.insert(recipeIngredients).values(lineRows(row.id, lines)).run();
    return { ok: true as const, id: row.id };
  });
}

/** Edits title, servings and lines. The source link or photo is kept (AC-20). */
export function updateRecipe(
  householdId: string,
  id: string,
  input: unknown,
): { ok: true } | { ok: false; errors: RecipeErrors } | { ok: false; notFound: true } {
  const db = getDb();
  const existing = db.select().from(recipes).where(and(eq(recipes.id, id), eq(recipes.householdId, householdId))).get();
  if (!existing) return { ok: false, notFound: true };
  const v = validate(householdId, { ...(input as object), sourceUrl: existing.sourceUrl, sourcePhoto: existing.sourcePhoto });
  if (!v.ok) return v;
  const { title, servings, lines } = v.value;
  db.transaction((tx) => {
    tx.update(recipes)
      .set({ title, servings, updatedAt: Math.max(Date.now(), existing.updatedAt + 1) })
      .where(eq(recipes.id, id))
      .run();
    tx.delete(recipeIngredients).where(eq(recipeIngredients.recipeId, id)).run();
    tx.insert(recipeIngredients).values(lineRows(id, lines)).run();
  });
  return { ok: true };
}

export function plannedDatesFor(householdId: string, recipeId: string): string[] {
  return getDb()
    .select({ date: plannedDinners.date })
    .from(plannedDinners)
    .where(and(eq(plannedDinners.householdId, householdId), eq(plannedDinners.recipeId, recipeId)))
    .orderBy(asc(plannedDinners.date))
    .all()
    .map((r) => r.date);
}

/** AC-25: without confirm, a planned recipe returns its dates instead of being deleted. */
export function deleteRecipe(
  householdId: string,
  id: string,
  confirm: boolean,
): { ok: true } | { ok: false; needsConfirm: true; dates: string[] } | { ok: false; notFound: true } {
  const db = getDb();
  const existing = db.select({ id: recipes.id }).from(recipes).where(and(eq(recipes.id, id), eq(recipes.householdId, householdId))).get();
  if (!existing) return { ok: false, notFound: true };
  const dates = plannedDatesFor(householdId, id);
  if (dates.length && !confirm) return { ok: false, needsConfirm: true, dates };
  db.transaction((tx) => {
    tx.delete(plannedDinners).where(and(eq(plannedDinners.householdId, householdId), eq(plannedDinners.recipeId, id))).run();
    tx.delete(recipes).where(eq(recipes.id, id)).run();
  });
  return { ok: true };
}

export function listRecipes(householdId: string, query?: string): RecipeSummary[] {
  const rows = getDb()
    .select({ id: recipes.id, title: recipes.title, servings: recipes.servings, sourceUrl: recipes.sourceUrl, sourcePhoto: recipes.sourcePhoto })
    .from(recipes)
    .where(eq(recipes.householdId, householdId))
    .all();
  const q = query?.trim().toLocaleLowerCase("da");
  return rows
    .filter((r) => !q || r.title.toLocaleLowerCase("da").includes(q))
    .sort((a, b) => a.title.localeCompare(b.title, "da"));
}

export function getRecipe(householdId: string, id: string): RecipeDetail | null {
  const db = getDb();
  const r = db.select().from(recipes).where(and(eq(recipes.id, id), eq(recipes.householdId, householdId))).get();
  if (!r) return null;
  const ingredients = db
    .select()
    .from(recipeIngredients)
    .where(eq(recipeIngredients.recipeId, id))
    .orderBy(asc(recipeIngredients.position))
    .all()
    .map((l) => ({ id: l.id, raw: l.rawText, parsed: l.parsed, qty: l.qty, qtyLow: l.qtyLow, unit: l.unit, item: l.itemName, note: l.note }));
  return { id: r.id, title: r.title, servings: r.servings, sourceUrl: r.sourceUrl, sourcePhoto: r.sourcePhoto, updatedAt: r.updatedAt, ingredients };
}

/** Recipes with their ingredients for a set of ids within the household (used by the grocery list). */
export function getRecipesWithIngredients(householdId: string, ids: string[]): Map<string, RecipeDetail> {
  const out = new Map<string, RecipeDetail>();
  if (!ids.length) return out;
  const db = getDb();
  const rows = db.select().from(recipes).where(and(eq(recipes.householdId, householdId), inArray(recipes.id, ids))).all();
  const lines = db
    .select()
    .from(recipeIngredients)
    .where(inArray(recipeIngredients.recipeId, rows.map((r) => r.id)))
    .orderBy(asc(recipeIngredients.position))
    .all();
  for (const r of rows) {
    out.set(r.id, { id: r.id, title: r.title, servings: r.servings, sourceUrl: r.sourceUrl, sourcePhoto: r.sourcePhoto, updatedAt: r.updatedAt, ingredients: [] });
  }
  for (const l of lines) {
    out.get(l.recipeId)?.ingredients.push({ id: l.id, raw: l.rawText, parsed: l.parsed, qty: l.qty, qtyLow: l.qtyLow, unit: l.unit, item: l.itemName, note: l.note });
  }
  return out;
}
