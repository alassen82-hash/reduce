// Merge a regenerated list with the existing one (AC-36, plan §4.6).

import type { GroceryLine } from "./grocery";
import type { Dimension } from "./units";

export type ExistingItem = {
  id: string;
  source: "recipe" | "manual" | "unparsed";
  itemKey: string | null;
  dimension: Dimension | null;
  displayName: string;
  checked: boolean;
};

function matchKey(i: { source: string; itemKey: string | null; dimension: string | null; displayName: string }) {
  return i.source === "unparsed" ? `u|${i.displayName}` : `r|${i.itemKey}|${i.dimension ?? ""}`;
}

export function mergeRegenerated(
  oldItems: ExistingItem[],
  fresh: GroceryLine[],
): { recipeItems: (GroceryLine & { checked: boolean })[]; manualItems: ExistingItem[] } {
  const checked = new Set(oldItems.filter((i) => i.source !== "manual" && i.checked).map(matchKey));
  return {
    recipeItems: fresh.map((line) => ({ ...line, checked: checked.has(matchKey(line)) })),
    manualItems: oldItems.filter((i) => i.source === "manual"),
  };
}
