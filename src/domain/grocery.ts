// Grocery list generation (plan §4.5). Pure module: no I/O.

import { AISLE_ORDER, resolveAisle, type Aisle } from "./aisles";
import { itemKey } from "./item-key";
import { roundUp } from "./rounding";
import { formatAmount, toBase, type Dimension } from "./units";

export type IngredientRow = {
  rawText: string;
  parsed: boolean;
  qty: number | null;
  unit: string | null;
  itemName: string | null;
};

export type PlannedDinner = {
  date: string;
  servings: number;
  recipe: { id: string; title: string; servings: number; ingredients: IngredientRow[] };
};

export type GroceryLine = {
  source: "recipe" | "unparsed";
  itemKey: string | null;
  displayName: string;
  /** rounded amount in the base unit (g, ml, count); null when no quantity */
  qty: number | null;
  displayQty: string | null;
  /** display unit after formatting (g, kg, dl, dåser, …) */
  unit: string | null;
  dimension: Dimension | null;
  aisle: Aisle;
  /** titles of the recipes this line comes from (AC-47) */
  sources: string[];
  /** some recipes give an amount, others say "to taste" */
  toTaste: boolean;
};

export type BuildInput = {
  dinners: PlannedDinner[];
  /** item keys the household always has (AC-40) */
  staples: ReadonlySet<string>;
  /** item key → aisle code (AC-34) */
  overrides: ReadonlyMap<string, string>;
};

type Group = {
  key: string;
  dimension: Dimension | null;
  name: string;
  amount: number;
  hasAmount: boolean;
  toTaste: boolean;
  sources: string[];
  order: number;
};

function capitalise(s: string): string {
  return s.charAt(0).toLocaleUpperCase("da") + s.slice(1);
}

function addSource(sources: string[], title: string) {
  if (!sources.includes(title)) sources.push(title);
}

export function sortLines<T extends { aisle: Aisle; displayName: string }>(lines: T[]): T[] {
  return [...lines].sort(
    (a, b) =>
      AISLE_ORDER.indexOf(a.aisle) - AISLE_ORDER.indexOf(b.aisle) ||
      a.displayName.localeCompare(b.displayName, "da"),
  );
}

export function buildGroceryList(input: BuildInput): { lines: GroceryLine[]; staples: GroceryLine[] } {
  const groups = new Map<string, Group>();
  const noAmount = new Map<string, Group>(); // key → group of lines without quantity
  const unparsed: GroceryLine[] = [];
  let order = 0;

  for (const dinner of input.dinners) {
    const { recipe } = dinner;
    const factor = recipe.servings > 0 ? dinner.servings / recipe.servings : 1;

    for (const ing of recipe.ingredients) {
      if (!ing.parsed || !ing.itemName) {
        unparsed.push({
          source: "unparsed",
          itemKey: null,
          displayName: ing.rawText,
          qty: null,
          displayQty: null,
          unit: null,
          dimension: null,
          aisle: "other",
          sources: [recipe.title],
          toTaste: false,
        });
        continue;
      }

      const key = itemKey(ing.itemName);
      if (ing.qty === null) {
        const g = noAmount.get(key) ?? {
          key, dimension: null, name: ing.itemName, amount: 0, hasAmount: false, toTaste: false, sources: [], order: order++,
        };
        addSource(g.sources, recipe.title);
        noAmount.set(key, g);
        continue;
      }

      const { amount, dimension } = toBase(ing.qty * factor, ing.unit);
      const gk = `${key}|${dimension}`;
      const g = groups.get(gk) ?? {
        key, dimension, name: ing.itemName, amount: 0, hasAmount: true, toTaste: false, sources: [], order: order++,
      };
      g.amount += amount;
      addSource(g.sources, recipe.title);
      groups.set(gk, g);
    }
  }

  // "salt efter smag" next to "1 tsk salt": fold into the first quantity group
  for (const [key, g] of noAmount) {
    const withAmount = [...groups.values()].filter((x) => x.key === key).sort((a, b) => a.order - b.order)[0];
    if (withAmount) {
      withAmount.toTaste = true;
      for (const s of g.sources) addSource(withAmount.sources, s);
    } else {
      groups.set(`${key}|none`, g);
    }
  }

  const lines: GroceryLine[] = [];
  const staples: GroceryLine[] = [];
  const seenStaple = new Set<string>();

  for (const g of [...groups.values()].sort((a, b) => a.order - b.order)) {
    let qty: number | null = null;
    let displayQty: string | null = null;
    let unit: string | null = null;
    if (g.hasAmount && g.dimension) {
      qty = roundUp(g.amount, g.dimension);
      const f = formatAmount(qty, g.dimension);
      displayQty = f.qty;
      unit = f.unit;
    }
    const line: GroceryLine = {
      source: "recipe",
      itemKey: g.key,
      displayName: capitalise(g.name),
      qty,
      displayQty,
      unit,
      dimension: g.hasAmount ? g.dimension : null,
      aisle: resolveAisle(g.key, input.overrides),
      sources: g.sources,
      toTaste: g.toTaste,
    };
    if (input.staples.has(g.key)) {
      if (!seenStaple.has(g.key)) {
        seenStaple.add(g.key);
        staples.push(line);
      }
      continue;
    }
    lines.push(line);
  }

  return { lines: sortLines([...lines, ...unparsed]), staples: sortLines(staples) };
}
