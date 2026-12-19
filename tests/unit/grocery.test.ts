import { describe, expect, it } from "vitest";
import { buildGroceryList, type PlannedDinner, type IngredientRow } from "@/domain/grocery";
import { parseIngredient } from "@/domain/ingredient-parser";
import { itemKey } from "@/domain/item-key";

let n = 0;
function recipe(title: string, servings: number, lines: string[]) {
  const ingredients: IngredientRow[] = lines.map((raw) => {
    const p = parseIngredient(raw);
    return p.parsed
      ? { rawText: raw, parsed: true, qty: p.qty, unit: p.unit, itemName: p.item }
      : { rawText: raw, parsed: false, qty: null, unit: null, itemName: null };
  });
  return { id: `r${++n}`, title, servings, ingredients };
}
function dinner(r: ReturnType<typeof recipe>, servings: number, date = "2026-12-14"): PlannedDinner {
  return { date, servings, recipe: r };
}
const none = { staples: new Set<string>(), overrides: new Map<string, string>() };
const find = (lines: ReturnType<typeof buildGroceryList>["lines"], name: string) =>
  lines.filter((l) => l.displayName.toLowerCase() === name.toLowerCase());

describe("buildGroceryList", () => {
  it("scales by slot servings ÷ recipe servings (AC-27)", () => {
    const r = recipe("Frikadeller", 4, ["500 g hakket svinekød", "1 æg"]);
    const { lines } = buildGroceryList({ dinners: [dinner(r, 6)], ...none });
    expect(find(lines, "hakket svinekød")[0]).toMatchObject({ qty: 750, displayQty: "750", unit: "g" });
    expect(find(lines, "æg")[0]).toMatchObject({ qty: 2, displayQty: "2", unit: "stk" }); // 1.5 → 2
  });

  it("sums the same item across units of one dimension (AC-29)", () => {
    const a = recipe("A", 4, ["500 g kartofler", "1 dl mælk"]);
    const b = recipe("B", 4, ["1 kg kartofler", "2 spsk mælk"]);
    const { lines } = buildGroceryList({ dinners: [dinner(a, 4), dinner(b, 4, "2026-12-15")], ...none });
    expect(find(lines, "kartofler")).toHaveLength(1);
    expect(find(lines, "kartofler")[0]).toMatchObject({ qty: 1500, displayQty: "1,5", unit: "kg" });
    expect(find(lines, "mælk")[0]).toMatchObject({ qty: 150, displayQty: "1,5", unit: "dl" }); // 100 + 30 → 150
  });

  it("merges singular and plural names (AC-28)", () => {
    const a = recipe("A", 2, ["2 gulerødder"]);
    const b = recipe("B", 2, ["1 gulerod"]);
    const { lines } = buildGroceryList({ dinners: [dinner(a, 2), dinner(b, 2)], ...none });
    const carrots = lines.filter((l) => l.itemKey === itemKey("gulerod"));
    expect(carrots).toHaveLength(1);
    expect(carrots[0].qty).toBe(3);
  });

  it("keeps different dimensions on separate lines (AC-30)", () => {
    const a = recipe("A", 4, ["125 g smør", "1 hvidløg"]);
    const b = recipe("B", 4, ["1 dl smør", "3 fed hvidløg"]);
    const { lines } = buildGroceryList({ dinners: [dinner(a, 4), dinner(b, 4)], ...none });
    expect(find(lines, "smør").map((l) => l.unit).sort()).toEqual(["dl", "g"]);
    expect(find(lines, "hvidløg").map((l) => l.unit).sort()).toEqual(["fed", "stk"]);
  });

  it("adds up the same recipe planned twice", () => {
    const r = recipe("Pasta", 4, ["400 g spaghetti"]);
    const { lines } = buildGroceryList({ dinners: [dinner(r, 4), dinner(r, 4, "2026-12-16")], ...none });
    expect(find(lines, "spaghetti")[0]).toMatchObject({ qty: 800, sources: ["Pasta"] });
  });

  it("lists unparsed lines verbatim under 'other' without merging (AC-35)", () => {
    const a = recipe("A", 4, ["Til saucen:", "Kartofler 1 kg"]);
    const b = recipe("B", 4, ["Kartofler 1 kg"]);
    const { lines } = buildGroceryList({ dinners: [dinner(a, 4), dinner(b, 4)], ...none });
    const unparsed = lines.filter((l) => l.source === "unparsed");
    expect(unparsed.map((l) => l.displayName).sort()).toEqual(["Kartofler 1 kg", "Kartofler 1 kg", "Til saucen:"]);
    expect(unparsed.every((l) => l.aisle === "other" && l.qty === null)).toBe(true);
  });

  it("leaves staples out and collects them separately (AC-40)", () => {
    const r = recipe("A", 4, ["1 tsk salt", "peber", "500 g mel"]);
    const staples = new Set([itemKey("salt"), itemKey("peber")]);
    const { lines, staples: st } = buildGroceryList({ dinners: [dinner(r, 4)], staples, overrides: new Map() });
    expect(find(lines, "salt")).toHaveLength(0);
    expect(find(lines, "peber")).toHaveLength(0);
    expect(st.map((s) => s.itemKey).sort()).toEqual([itemKey("peber"), itemKey("salt")].sort());
  });

  it("marks quantity lines that also appear without amount as '+ efter smag'", () => {
    const a = recipe("A", 4, ["1 tsk salt"]);
    const b = recipe("B", 4, ["salt efter smag"]);
    const c = recipe("C", 4, ["frisk timian"]);
    const { lines } = buildGroceryList({ dinners: [dinner(a, 4), dinner(b, 4), dinner(c, 4)], ...none });
    expect(find(lines, "salt")).toHaveLength(1);
    expect(find(lines, "salt")[0]).toMatchObject({ toTaste: true, qty: 5, unit: "ml" });
    expect(find(lines, "frisk timian")[0]).toMatchObject({ qty: null, unit: null, toTaste: false });
  });

  it("remembers which recipes each line comes from (AC-47)", () => {
    const a = recipe("Kylling i karry", 4, ["2 gulerødder"]);
    const b = recipe("Lasagne", 4, ["1 gulerod"]);
    const { lines } = buildGroceryList({ dinners: [dinner(a, 4), dinner(b, 4)], ...none });
    expect(find(lines, "gulerødder")[0].sources).toEqual(["Kylling i karry", "Lasagne"]);
  });

  it("applies aisle overrides and sorts by aisle order, then name (AC-33, AC-34)", () => {
    const r = recipe("A", 4, ["1 l mælk", "500 g kartofler", "200 g bacon", "1 pakke lasagneplader", "Til pynt:", "2 løg"]);
    const overrides = new Map([[itemKey("bacon"), "other"]]);
    const { lines } = buildGroceryList({ dinners: [dinner(r, 4)], staples: new Set(), overrides });
    expect(lines.map((l) => [l.aisle, l.displayName])).toEqual([
      ["produce", "Kartofler"],
      ["produce", "Løg"],
      ["dairy", "Mælk"],
      ["pantry", "Lasagneplader"],
      ["other", "Bacon"],
      ["other", "Til pynt:"],
    ]);
  });

  it("uses Danish plurals for count units (AC-48)", () => {
    const r = recipe("A", 2, ["1 dåse hakkede tomater"]);
    const { lines } = buildGroceryList({ dinners: [dinner(r, 6)], ...none });
    expect(find(lines, "hakkede tomater")[0]).toMatchObject({ displayQty: "3", unit: "dåser" });
  });

  it("returns empty lists for an empty week", () => {
    expect(buildGroceryList({ dinners: [], ...none })).toEqual({ lines: [], staples: [] });
  });
});
