import { describe, expect, it } from "vitest";
import { mergeRegenerated, type ExistingItem } from "@/domain/regenerate";
import { planHash } from "@/domain/plan-hash";
import type { GroceryLine } from "@/domain/grocery";

const line = (over: Partial<GroceryLine>): GroceryLine => ({
  source: "recipe", itemKey: "x", displayName: "X", qty: 1, displayQty: "1", unit: "stk",
  dimension: "count:stk", aisle: "other", sources: [], toTaste: false, ...over,
});
const existing = (over: Partial<ExistingItem>): ExistingItem => ({
  id: "i", source: "recipe", itemKey: "x", dimension: "count:stk", displayName: "X", checked: false, ...over,
});

describe("mergeRegenerated (AC-36)", () => {
  it("keeps manual items and the checked state of items still on the list", () => {
    const old = [
      existing({ id: "1", itemKey: "løg", dimension: "count:stk", checked: true }),
      existing({ id: "2", itemKey: "mælk", dimension: "volume", checked: true }),
      existing({ id: "3", source: "manual", itemKey: "køkkenrulle", dimension: null, displayName: "Køkkenrulle", checked: true }),
      existing({ id: "4", source: "unparsed", itemKey: null, dimension: null, displayName: "1 bundt frisk timian", checked: true }),
    ];
    const fresh = [
      line({ itemKey: "løg", dimension: "count:stk", displayName: "Løg" }),
      line({ itemKey: "mælk", dimension: "mass", displayName: "Mælk" }), // dimension changed → not same item
      line({ source: "unparsed", itemKey: null, dimension: null, displayName: "1 bundt frisk timian" }),
      line({ itemKey: "gulerod", displayName: "Gulerod" }),
    ];
    const merged = mergeRegenerated(old, fresh);
    expect(merged.recipeItems.map((i) => [i.displayName, i.checked])).toEqual([
      ["Løg", true],
      ["Mælk", false],
      ["1 bundt frisk timian", true],
      ["Gulerod", false],
    ]);
    expect(merged.manualItems.map((i) => i.id)).toEqual(["3"]);
  });
});

describe("planHash (AC-36)", () => {
  const base = {
    dinners: [
      { date: "2026-12-14", recipeId: "a", servings: 4, recipeUpdatedAt: "2026-12-01T10:00:00Z" },
      { date: "2026-12-15", recipeId: "b", servings: 4, recipeUpdatedAt: "2026-12-01T10:00:00Z" },
    ],
    staples: ["salt", "peber"],
    overrides: [["smør", "pantry"]] as [string, string][],
  };

  it("is stable regardless of order", () => {
    const reordered = {
      dinners: [...base.dinners].reverse(),
      staples: [...base.staples].reverse(),
      overrides: base.overrides,
    };
    expect(planHash(reordered)).toBe(planHash(base));
    expect(planHash(base)).toMatch(/^[0-9a-f]{64}$/);
  });

  it.each([
    ["servings", { ...base, dinners: [{ ...base.dinners[0], servings: 6 }, base.dinners[1]] }],
    ["recipe edit", { ...base, dinners: [{ ...base.dinners[0], recipeUpdatedAt: "2026-12-02T10:00:00Z" }, base.dinners[1]] }],
    ["recipe swap", { ...base, dinners: [{ ...base.dinners[0], recipeId: "c" }, base.dinners[1]] }],
    ["staples", { ...base, staples: ["salt"] }],
    ["overrides", { ...base, overrides: [["smør", "dairy"]] as [string, string][] }],
    ["dinner removed", { ...base, dinners: [base.dinners[0]] }],
  ])("changes on %s", (_, changed) => {
    expect(planHash(changed)).not.toBe(planHash(base));
  });
});
