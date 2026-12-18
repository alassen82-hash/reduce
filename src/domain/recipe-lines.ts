// Recipe lines as edited in the review form. Pure: used on the client (live
// re-parse) and on the server (authoritative normalisation before saving).
import { parseIngredient } from "./ingredient-parser";
import { formatNumber, lookupUnit } from "./units";

export type DraftLine = {
  raw: string;
  parsed: boolean;
  qty: number | null;
  qtyLow: number | null;
  unit: string | null;
  item: string | null;
  note: string | null;
};

/** What the form sends for a line: either plain text, or edited fields. */
export type LineInput = {
  raw?: string | null;
  qty?: number | string | null;
  unit?: string | null;
  item?: string | null;
  note?: string | null;
};

export function lineFromText(raw: string): DraftLine {
  const p = parseIngredient(raw);
  return p.parsed
    ? { raw: p.raw, parsed: true, qty: p.qty, qtyLow: p.qtyLow, unit: p.unit, item: p.item, note: p.note }
    : { raw: p.raw, parsed: false, qty: null, qtyLow: null, unit: null, item: null, note: null };
}

function toQty(value: LineInput["qty"]): number | null | "invalid" {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).trim().replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n < 100_000 ? n : "invalid";
}

/** The text a structured line is shown and stored as. */
export function composeRaw(qty: number | null, unit: string | null, item: string, note: string | null): string {
  return [qty !== null ? formatNumber(qty) : null, unit, item].filter(Boolean).join(" ") + (note ? `, ${note}` : "");
}

/** Returns null for a blank line (dropped). */
export function normaliseLine(input: LineInput): DraftLine | null {
  const item = input.item?.replace(/\s+/g, " ").trim();
  if (item) {
    const note = input.note?.replace(/\s+/g, " ").trim() || null;
    const qty = toQty(input.qty);
    const unitText = input.unit?.trim() ?? "";
    const unit = unitText ? lookupUnit(unitText) : null;
    if (qty === "invalid" || (unitText && !unit)) {
      // can't trust the fields: fall back to parsing what the member typed
      const text = [input.qty, unitText, item].filter((v) => v !== null && v !== undefined && v !== "").join(" ");
      return lineFromText(text + (note ? `, ${note}` : ""));
    }
    const unitCode = unit?.code ?? null;
    return { raw: composeRaw(qty, unitCode, item, note), parsed: true, qty, qtyLow: null, unit: unitCode, item, note };
  }
  const raw = input.raw?.replace(/\s+/g, " ").trim();
  if (!raw) return null;
  return lineFromText(raw);
}
