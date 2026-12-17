// schema.org Recipe extraction from JSON-LD, plus an HTML → text reducer used
// as Claude input when a page has no structured data (plan §4.8).

export type RawRecipe = {
  title: string;
  servings: number | null;
  lines: string[];
  sourceUrl?: string;
  sourcePhoto?: string;
};

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  aelig: "æ", AElig: "Æ", oslash: "ø", Oslash: "Ø", aring: "å", Aring: "Å",
  eacute: "é", Eacute: "É", egrave: "è", uuml: "ü", ouml: "ö", auml: "ä",
  frac12: "½", frac14: "¼", frac34: "¾", frac13: "⅓", frac23: "⅔",
  ndash: "–", mdash: "—", hellip: "…", deg: "°", times: "×",
  rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", laquo: "«", raquo: "»", copy: "©",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (m, code: string) => {
    if (code[0] === "#") {
      const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return NAMED_ENTITIES[code] ?? NAMED_ENTITIES[code.toLowerCase()] ?? m;
  });
}

/** strip tags, decode entities, collapse whitespace */
function cleanText(s: string): string {
  return decodeEntities(s.replace(/<[^>]*>/g, " "))
    .replace(/[\s ]+/g, " ")
    .trim();
}

export function parseYield(value: unknown): number | null {
  const values = Array.isArray(value) ? value : [value];
  for (const v of values) {
    if (typeof v === "number") {
      if (Number.isFinite(v) && v > 0) return Math.ceil(v);
      continue;
    }
    if (typeof v !== "string") continue;
    // ranges keep the upper bound, as for ingredients
    const range = v.match(/(\d+)\s*(?:-|–|til)\s*(\d+)/);
    if (range) return Number(range[2]) || null;
    const n = v.match(/\d+/);
    if (n && Number(n[0]) > 0) return Number(n[0]);
  }
  return null;
}

function isRecipe(node: unknown): node is Record<string, unknown> {
  if (!node || typeof node !== "object") return false;
  const type = (node as Record<string, unknown>)["@type"];
  const types = Array.isArray(type) ? type : [type];
  return types.some((t) => typeof t === "string" && t.replace(/^.*[/#]/, "") === "Recipe");
}

function findRecipe(node: unknown, depth = 0): Record<string, unknown> | null {
  if (depth > 6 || !node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const n of node) {
      const r = findRecipe(n, depth + 1);
      if (r) return r;
    }
    return null;
  }
  if (isRecipe(node)) return node;
  const obj = node as Record<string, unknown>;
  for (const key of ["@graph", "mainEntity", "mainEntityOfPage", "itemListElement", "item"]) {
    if (key in obj) {
      const r = findRecipe(obj[key], depth + 1);
      if (r) return r;
    }
  }
  return null;
}

function toLines(value: unknown): string[] {
  const list = Array.isArray(value) ? value : typeof value === "string" ? value.split(/\n/) : [];
  return list
    .map((v) => (typeof v === "string" ? v : v && typeof v === "object" && "text" in v ? String((v as { text: unknown }).text) : ""))
    .map(cleanText)
    .filter(Boolean);
}

export function extractJsonLdRecipe(html: string): RawRecipe | null {
  const scripts = html.matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi);
  for (const [, body] of scripts) {
    let data: unknown;
    try {
      data = JSON.parse(body!.trim());
    } catch {
      continue;
    }
    const recipe = findRecipe(data);
    if (!recipe) continue;
    const lines = toLines(recipe.recipeIngredient ?? recipe.ingredients);
    if (!lines.length) continue;
    return {
      title: cleanText(String(recipe.name ?? recipe.headline ?? "")),
      servings: parseYield(recipe.recipeYield ?? recipe.yield),
      lines,
    };
  }
  return null;
}

/** The page's title from <title> or the first <h1>, as a last resort. */
export function pageTitle(html: string): string {
  const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1];
  const title = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  return cleanText(h1 ?? title ?? "");
}

const BLOCK_TAGS = "p|div|li|ul|ol|h[1-6]|tr|table|section|article|header|br|dd|dt|blockquote|figure|figcaption";

/** Readable text of a page for Claude: no scripts, styles, nav, footer or forms. */
export function htmlToText(html: string, maxChars = 30_000): string {
  const text = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|nav|footer|form|iframe|template|button|select)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<head\b[\s\S]*?<\/head>/i, " ")
    .replace(new RegExp(`<\\/?(?:${BLOCK_TAGS})\\b[^>]*>`, "gi"), "\n")
    .replace(/<[^>]*>/g, " ");
  const lines = decodeEntities(text)
    .split("\n")
    .map((l) => l.replace(/[\s ]+/g, " ").trim())
    .filter(Boolean);
  let out = lines.join("\n");
  if (out.length > maxChars) out = out.slice(0, maxChars);
  return out;
}
