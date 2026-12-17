import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "./db/client";
import { aisleOverrides, groceryItems, groceryLists, staples } from "./db/schema";
import { currentHash } from "./lists";
import { parseIngredient } from "@/domain/ingredient-parser";
import { itemKey as toItemKey } from "@/domain/item-key";
import { isAisle, resolveAisle } from "@/domain/aisles";
import { formatAmount, toBase } from "@/domain/units";

type Fail = { ok: false };

/** The item, if it belongs to one of this household's lists (AC-8). */
function ownItem(householdId: string, itemId: string) {
  return (
    getDb()
      .select({ item: groceryItems })
      .from(groceryItems)
      .innerJoin(groceryLists, eq(groceryLists.id, groceryItems.listId))
      .where(and(eq(groceryItems.id, String(itemId)), eq(groceryLists.householdId, householdId)))
      .get()?.item ?? null
  );
}

export function toggleItem(householdId: string, itemId: string): { ok: true; checked: boolean } | Fail {
  const item = ownItem(householdId, itemId);
  if (!item) return { ok: false };
  getDb().update(groceryItems).set({ checked: !item.checked }).where(eq(groceryItems.id, item.id)).run();
  return { ok: true, checked: !item.checked };
}

export function deleteItem(householdId: string, itemId: string): { ok: true } | Fail {
  const item = ownItem(householdId, itemId);
  if (!item) return { ok: false };
  getDb().delete(groceryItems).where(eq(groceryItems.id, item.id)).run();
  return { ok: true };
}

/** "2 l mælk" or "køkkenrulle": its own line, aisle from the lookup (AC-38). */
export function addManualItem(householdId: string, listId: string, text: string): { ok: true; id: string } | Fail {
  const db = getDb();
  const list = db.select().from(groceryLists).where(and(eq(groceryLists.id, String(listId)), eq(groceryLists.householdId, householdId))).get();
  const raw = String(text ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  if (!list || !raw) return { ok: false };

  const parsed = parseIngredient(raw);
  const name = parsed.parsed ? parsed.item : raw;
  const key = toItemKey(name);
  const overrides = new Map(
    db.select().from(aisleOverrides).where(eq(aisleOverrides.householdId, householdId)).all().map((o) => [o.itemKey, o.aisle]),
  );
  let qty: number | null = null;
  let displayQty: string | null = null;
  let unit: string | null = null;
  let dimension: string | null = null;
  if (parsed.parsed && parsed.qty !== null) {
    const base = toBase(parsed.qty, parsed.unit);
    const shown = formatAmount(base.amount, base.dimension);
    qty = base.amount;
    displayQty = shown.qty;
    unit = shown.unit;
    dimension = base.dimension;
  }
  const position = Number(
    db.select({ max: sql<number>`coalesce(max(${groceryItems.position}), -1)` }).from(groceryItems).where(eq(groceryItems.listId, list.id)).get()?.max ?? -1,
  ) + 1;
  const row = db
    .insert(groceryItems)
    .values({
      listId: list.id,
      source: "manual",
      itemKey: key,
      displayName: name.charAt(0).toLocaleUpperCase("da") + name.slice(1),
      qty,
      displayQty,
      unit,
      dimension,
      aisle: resolveAisle(key, overrides),
      sources: "[]",
      position,
    })
    .returning({ id: groceryItems.id })
    .get();
  return { ok: true, id: row.id };
}

/**
 * Applies a household-wide change to the matching items in existing lists now.
 * Lists that were up to date before the change stay up to date.
 */
function applyToLists(householdId: string, key: string, set: Partial<typeof groceryItems.$inferInsert>, change: () => void) {
  const db = getDb();
  const lists = db
    .selectDistinct({ id: groceryLists.id, startDate: groceryLists.startDate, endDate: groceryLists.endDate, planHash: groceryLists.planHash })
    .from(groceryLists)
    .innerJoin(groceryItems, eq(groceryItems.listId, groceryLists.id))
    .where(and(eq(groceryLists.householdId, householdId), eq(groceryItems.itemKey, key)))
    .all();
  const fresh = lists.filter((l) => currentHash(householdId, l.startDate, l.endDate) === l.planHash);
  db.transaction((tx) => {
    change();
    if (lists.length) {
      tx.update(groceryItems)
        .set(set)
        .where(and(eq(groceryItems.itemKey, key), inArray(groceryItems.listId, lists.map((l) => l.id)), sql`${groceryItems.source} <> 'unparsed'`))
        .run();
    }
  });
  for (const l of fresh) {
    db.update(groceryLists).set({ planHash: currentHash(householdId, l.startDate, l.endDate) }).where(eq(groceryLists.id, l.id)).run();
  }
}

/** Remembers the aisle for this item in all future lists, and moves it now (AC-34). */
export function setAisle(householdId: string, input: { itemKey: string; aisle: string }): { ok: true } | Fail {
  const key = String(input.itemKey ?? "").trim();
  if (!key || !isAisle(input.aisle)) return { ok: false };
  applyToLists(householdId, key, { aisle: input.aisle }, () => {
    getDb()
      .insert(aisleOverrides)
      .values({ householdId, itemKey: key, aisle: input.aisle })
      .onConflictDoUpdate({ target: [aisleOverrides.householdId, aisleOverrides.itemKey], set: { aisle: input.aisle } })
      .run();
  });
  return { ok: true };
}

export function addStaple(householdId: string, input: { itemKey: string; displayName: string }): { ok: true } | Fail {
  const key = String(input.itemKey ?? "").trim();
  const name = String(input.displayName ?? "").trim() || key;
  if (!key) return { ok: false };
  applyToLists(householdId, key, { isStaple: true }, () => {
    getDb().insert(staples).values({ householdId, itemKey: key, displayName: name }).onConflictDoNothing().run();
  });
  return { ok: true };
}

export function removeStaple(householdId: string, itemKey: string): { ok: true } {
  const key = String(itemKey ?? "").trim();
  applyToLists(householdId, key, { isStaple: false }, () => {
    getDb().delete(staples).where(and(eq(staples.householdId, householdId), eq(staples.itemKey, key))).run();
  });
  return { ok: true };
}

export function listStaples(householdId: string): { itemKey: string; displayName: string }[] {
  return getDb()
    .select({ itemKey: staples.itemKey, displayName: staples.displayName })
    .from(staples)
    .where(eq(staples.householdId, householdId))
    .all()
    .sort((a, b) => a.displayName.localeCompare(b.displayName, "da"));
}

/** "Tilføj til listen" from the staples section: this week only (AC-40). */
export function restoreStapleItem(householdId: string, itemId: string): { ok: true } | Fail {
  const item = ownItem(householdId, itemId);
  if (!item) return { ok: false };
  getDb().update(groceryItems).set({ isStaple: false }).where(eq(groceryItems.id, item.id)).run();
  return { ok: true };
}
