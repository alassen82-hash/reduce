// Deterministic Danish ingredient-line parser (plan §4.1).
// Every raw line, whatever its source (JSON-LD, Claude, user edit), goes
// through this function. Pure module: no I/O.

import { MULTI_WORD_UNITS, lookupUnit } from "./units";

export type ParsedLine =
  | {
      parsed: true;
      raw: string;
      qty: number | null;
      qtyLow: number | null;
      unit: string | null;
      item: string;
      note: string | null;
    }
  | { parsed: false; raw: string };

const UNICODE_FRACTIONS: Record<string, number> = {
  "½": 1 / 2, "¼": 1 / 4, "¾": 3 / 4, "⅓": 1 / 3, "⅔": 2 / 3,
  "⅛": 1 / 8, "⅜": 3 / 8, "⅝": 5 / 8, "⅞": 7 / 8, "⅕": 1 / 5,
};
const FRAC_CLASS = "[½¼¾⅓⅔⅛⅜⅝⅞⅕]";

// Words placed after the item that describe preparation → note (AC-14).
const TRAILING_NOTE = new RegExp(
  "\\s(?:" +
    [
      "fint\\s?hakke(?:t|de)", "groft?\\s?hakke(?:t|de)", "hakke(?:t|de)",
      "fint\\s?revet", "revet", "fint\\s?snittet", "snittet", "skåret(?:\\s.*)?", "presset",
      "smeltet", "blødt", "udblødt(?:e)?", "kogt(?:e)?", "skyllet", "pillet", "renset", "afdryppet",
      "i\\s(?:tynde\\s|tykke\\s|små\\s|store\\s|grove\\s)?(?:skiver|tern|strimler|både|stykker|stave|halvmåner)",
      "til\\s(?:stegning|pynt|servering|smøring|panering|anretning|drys)",
      "efter\\s(?:smag|behov)",
    ].join("|") +
    ")(?:\\s.*)?$",
  "iu",
);

// Words placed before the item that are prep or size → note.
const LEADING_NOTE = new RegExp(
  "^(" +
    [
      "fint\\s?hakke(?:t|de)", "groft\\s?hakke(?:t|de)", "fint\\s?revet", "smeltet", "blødt", "udblødte?",
      "store", "stor", "små", "lille", "mellemstore", "mellemstor",
    ].join("|") +
    ")\\s+(?=\\S)",
  "iu",
);

type Num = { value: number; end: number };

function parseNumberAt(s: string): Num | null {
  let m: RegExpMatchArray | null;
  // mixed number: 1 1/2
  if ((m = s.match(/^(\d+)\s+(\d+)\/(\d+)/))) {
    return { value: Number(m[1]) + Number(m[2]) / Number(m[3]), end: m[0].length };
  }
  // simple fraction: 1/2
  if ((m = s.match(/^(\d+)\/(\d+)/))) {
    return { value: Number(m[1]) / Number(m[2]), end: m[0].length };
  }
  // decimal / integer with optional unicode fraction: 1,5 | 1½ | 1 ½
  if ((m = s.match(new RegExp(`^(\\d+(?:[.,]\\d+)?)(?:\\s?(${FRAC_CLASS}))?`, "u")))) {
    const base = Number(m[1].replace(",", "."));
    const frac = m[2] ? UNICODE_FRACTIONS[m[2]] : 0;
    return { value: base + frac, end: m[0].length };
  }
  // lone unicode fraction
  if ((m = s.match(new RegExp(`^(${FRAC_CLASS})`, "u")))) {
    return { value: UNICODE_FRACTIONS[m[1]], end: m[0].length };
  }
  return null;
}

function parseQuantity(s: string): { qty: number | null; qtyLow: number | null; rest: string } {
  let rest = s.replace(/^(?:ca\.?|cirka|omkring)\s+/iu, "");

  // words for numbers
  let m: RegExpMatchArray | null;
  if ((m = rest.match(/^(?:en|et)\s+halv[te]?\s+/iu)) || (m = rest.match(/^halv[te]?\s+/iu))) {
    return { qty: 0.5, qtyLow: null, rest: rest.slice(m[0].length) };
  }
  if ((m = rest.match(/^(?:en|et)\s+/iu))) {
    return { qty: 1, qtyLow: null, rest: rest.slice(m[0].length) };
  }

  const first = parseNumberAt(rest);
  if (!first) return { qty: null, qtyLow: null, rest };
  rest = rest.slice(first.end);

  // ranges: 2-3, 2–3, 2 - 3, 2 til 3 (upper bound kept, AC-44)
  const range = rest.match(/^\s*(?:-|–|—|til)\s*/u);
  if (range) {
    const second = parseNumberAt(rest.slice(range[0].length));
    if (second) {
      return {
        qty: second.value,
        qtyLow: first.value,
        rest: rest.slice(range[0].length + second.end),
      };
    }
  }
  return { qty: first.value, qtyLow: null, rest };
}

function parseUnit(s: string): { unit: string | null; rest: string } {
  const trimmed = s.trimStart();
  const lower = trimmed.toLowerCase();
  for (const mw of MULTI_WORD_UNITS) {
    if (lower.startsWith(mw + " ")) {
      return { unit: lookupUnit(mw)?.code ?? null, rest: trimmed.slice(mw.length) };
    }
  }
  const m = trimmed.match(/^([\p{L}]+\.?)(?=\s|$)/u);
  if (m) {
    const u = lookupUnit(m[1]);
    if (u) return { unit: u.code, rest: trimmed.slice(m[0].length) };
  }
  return { unit: null, rest: s };
}

function splitNotes(text: string): { item: string; notes: string[] } {
  const notes: string[] = [];
  let item = text;

  // parentheses → note
  item = item.replace(/\(([^)]*)\)/g, (_, inner: string) => {
    if (inner.trim()) notes.push(inner.trim());
    return " ";
  });

  // first comma → note
  const comma = item.indexOf(",");
  if (comma >= 0) {
    const after = item.slice(comma + 1).trim();
    if (after) notes.unshift(after);
    item = item.slice(0, comma);
  }
  item = item.replace(/\s+/g, " ").trim();

  // trailing prep phrase → note (only when something precedes it)
  const trailing = (" " + item).match(TRAILING_NOTE);
  if (trailing && trailing.index !== undefined && trailing.index > 0) {
    notes.unshift(trailing[0].trim());
    item = (" " + item).slice(0, trailing.index).trim();
  }

  // leading prep/size words → note
  const leading = item.match(LEADING_NOTE);
  if (leading) {
    notes.unshift(leading[1]);
    item = item.slice(leading[0].length).trim();
  }

  return { item: item.replace(/[\s.;:-]+$/u, "").trim(), notes };
}

export function parseIngredient(raw: string): ParsedLine {
  const fail: ParsedLine = { parsed: false, raw };
  let s = raw.replace(/\s+/g, " ").trim();
  s = s.replace(/^[-•*·–]\s*/u, "");
  if (!s) return fail;
  if (s.endsWith(":")) return fail; // section heading
  if (s.split(" ").length > 10) return fail; // instructions, not an ingredient

  const q = parseQuantity(s);
  let rest = q.rest;
  let unit: string | null = null;

  if (q.qty !== null) {
    const u = parseUnit(rest);
    unit = u.unit;
    rest = u.rest;
  } else if (/\d/.test(s)) {
    // digits but not as a leading quantity: ambiguous → let the user check it
    return fail;
  }

  const { item, notes } = splitNotes(rest.trim());
  if (!item || /^\d/.test(item)) return fail;

  return {
    parsed: true,
    raw,
    qty: q.qty,
    qtyLow: q.qtyLow,
    unit,
    item,
    note: notes.length ? notes.join(", ") : null,
  };
}
