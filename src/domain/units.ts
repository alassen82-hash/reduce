// Unit table, dimensions, base-unit conversion and display (plan §4.2).
// Pure module: no I/O.

export type Dimension = "mass" | "volume" | `count:${string}`;

export type UnitDef = {
  code: string;
  dimension: "mass" | "volume" | "count";
  /** multiply by this to get the base unit (g, ml, or 1 for counts) */
  factor: number;
  synonyms: string[];
  /** Danish singular/plural display forms for count units (AC-48) */
  singular?: string;
  plural?: string;
};

const UNITS: UnitDef[] = [
  // mass, base g
  { code: "g", dimension: "mass", factor: 1, synonyms: ["g", "gr", "gram", "grams"] },
  { code: "kg", dimension: "mass", factor: 1000, synonyms: ["kg", "kilo", "kilogram", "kilo gram"] },
  { code: "oz", dimension: "mass", factor: 28.35, synonyms: ["oz", "ounce", "ounces"] },
  { code: "lb", dimension: "mass", factor: 453.6, synonyms: ["lb", "lbs", "pound", "pounds"] },
  // volume, base ml
  { code: "ml", dimension: "volume", factor: 1, synonyms: ["ml", "milliliter"] },
  { code: "cl", dimension: "volume", factor: 10, synonyms: ["cl", "centiliter"] },
  { code: "dl", dimension: "volume", factor: 100, synonyms: ["dl", "deciliter"] },
  { code: "l", dimension: "volume", factor: 1000, synonyms: ["l", "liter", "litre"] },
  { code: "spsk", dimension: "volume", factor: 15, synonyms: ["spsk", "spiseske", "spiseskefuld", "spiseskefulde", "skeer", "spiseskeer"] },
  { code: "tsk", dimension: "volume", factor: 5, synonyms: ["tsk", "teske", "teskefuld", "teskefulde", "teskeer"] },
  { code: "knivspids", dimension: "volume", factor: 0.5, synonyms: ["knivspids", "knsp", "knivspidser"] },
  { code: "cup", dimension: "volume", factor: 240, synonyms: ["cup", "cups"] },
  { code: "tbsp", dimension: "volume", factor: 15, synonyms: ["tbsp", "tablespoon", "tablespoons"] },
  { code: "tsp", dimension: "volume", factor: 5, synonyms: ["tsp", "teaspoon", "teaspoons"] },
  { code: "floz", dimension: "volume", factor: 29.57, synonyms: ["fl oz", "floz", "fl. oz"] },
  // counts: each is its own dimension, never converted into each other
  { code: "stk", dimension: "count", factor: 1, synonyms: ["stk", "stykke", "stykker", "styk"], singular: "stk", plural: "stk" },
  { code: "fed", dimension: "count", factor: 1, synonyms: ["fed"], singular: "fed", plural: "fed" },
  { code: "dåse", dimension: "count", factor: 1, synonyms: ["dåse", "dåser", "ds"], singular: "dåse", plural: "dåser" },
  { code: "pakke", dimension: "count", factor: 1, synonyms: ["pakke", "pakker", "pk", "pkt", "pakning"], singular: "pakke", plural: "pakker" },
  { code: "bundt", dimension: "count", factor: 1, synonyms: ["bundt", "bundter", "bdt"], singular: "bundt", plural: "bundter" },
  { code: "skive", dimension: "count", factor: 1, synonyms: ["skive", "skiver"], singular: "skive", plural: "skiver" },
  { code: "pose", dimension: "count", factor: 1, synonyms: ["pose", "poser"], singular: "pose", plural: "poser" },
  { code: "glas", dimension: "count", factor: 1, synonyms: ["glas"], singular: "glas", plural: "glas" },
  { code: "bakke", dimension: "count", factor: 1, synonyms: ["bakke", "bakker"], singular: "bakke", plural: "bakker" },
  { code: "håndfuld", dimension: "count", factor: 1, synonyms: ["håndfuld", "håndfulde", "hf"], singular: "håndfuld", plural: "håndfulde" },
  { code: "stilk", dimension: "count", factor: 1, synonyms: ["stilk", "stilke"], singular: "stilk", plural: "stilke" },
  { code: "kvist", dimension: "count", factor: 1, synonyms: ["kvist", "kviste"], singular: "kvist", plural: "kviste" },
  { code: "blad", dimension: "count", factor: 1, synonyms: ["blad", "blade"], singular: "blad", plural: "blade" },
];

const BY_CODE = new Map(UNITS.map((u) => [u.code, u]));
const BY_SYNONYM = new Map<string, UnitDef>();
for (const u of UNITS) for (const s of u.synonyms) BY_SYNONYM.set(s, u);

/** Multi-word synonyms (e.g. "fl oz"), longest first, for the parser. */
export const MULTI_WORD_UNITS = UNITS.flatMap((u) => u.synonyms.filter((s) => s.includes(" "))).sort(
  (a, b) => b.length - a.length,
);

export function lookupUnit(token: string): UnitDef | null {
  const key = token.trim().toLowerCase().replace(/\.$/, "");
  if (!key) return null;
  return BY_SYNONYM.get(key) ?? null;
}

export function getUnit(code: string): UnitDef | null {
  return BY_CODE.get(code) ?? null;
}

/** A line with a quantity but no unit counts as "stk". */
export function dimensionOf(unitCode: string | null): Dimension {
  if (!unitCode) return "count:stk";
  const u = BY_CODE.get(unitCode);
  if (!u) return `count:${unitCode}`;
  return u.dimension === "count" ? `count:${u.code}` : u.dimension;
}

export function toBase(qty: number, unitCode: string | null): { amount: number; dimension: Dimension } {
  const dimension = dimensionOf(unitCode);
  const factor = unitCode ? (BY_CODE.get(unitCode)?.factor ?? 1) : 1;
  // avoid binary noise like 3 * 15.000000001
  const amount = Math.round(qty * factor * 1e6) / 1e6;
  return { amount, dimension };
}

export function countUnitOf(dimension: Dimension): string | null {
  return dimension.startsWith("count:") ? dimension.slice("count:".length) : null;
}

/** Singular/plural label for a unit code given a quantity (AC-48). */
export function unitLabel(code: string, qty: number): string {
  const u = BY_CODE.get(code);
  if (!u || u.dimension !== "count") return code;
  return qty === 1 ? (u.singular ?? code) : (u.plural ?? code);
}

/** Danish number formatting: decimal comma, no trailing zeros, max 2 decimals. */
export function formatNumber(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  const s = Number.isInteger(rounded) ? String(rounded) : String(rounded);
  return s.replace(".", ",");
}

function oneDecimal(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Choose a readable display unit for a base-unit amount (AC-31). */
export function formatAmount(base: number, dimension: Dimension): { qty: string; unit: string } {
  if (dimension === "mass") {
    if (base >= 1000) return { qty: formatNumber(oneDecimal(base / 1000)), unit: "kg" };
    return { qty: formatNumber(base), unit: "g" };
  }
  if (dimension === "volume") {
    if (base >= 1000) return { qty: formatNumber(oneDecimal(base / 1000)), unit: "l" };
    if (base >= 100) return { qty: formatNumber(oneDecimal(base / 100)), unit: "dl" };
    return { qty: formatNumber(base), unit: "ml" };
  }
  const code = countUnitOf(dimension) ?? "stk";
  return { qty: formatNumber(base), unit: unitLabel(code, base) };
}
