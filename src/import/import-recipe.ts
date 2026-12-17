import "server-only";
// URL / photo → RecipeDraft for the review form (plan §4.8). Nothing is saved
// to the recipes table here; only the photo file is stored (AC-15, AC-16).
import { fetchPage, type FetchResult } from "./fetch-url";
import { extractJsonLdRecipe, htmlToText, pageTitle, type RawRecipe } from "./jsonld";
import { extractWithClaude, type ExtractInput, type ExtractResult } from "./claude-extract";
import { lineFromText, type DraftLine } from "@/domain/recipe-lines";
import { deletePhoto, MAX_PHOTO_BYTES, savePhoto, sniffImageType } from "@/server/photos";

export type RecipeDraft = {
  title: string;
  servings: number | null;
  lines: DraftLine[];
  sourceUrl: string | null;
  sourcePhoto: string | null;
};

export type ImportError = "invalid-url" | "fetch-failed" | "not-found" | "unavailable" | "not-configured" | "bad-photo";
export type ImportResult = { ok: true; draft: RecipeDraft } | { ok: false; error: ImportError };

export type ImportDeps = {
  fetchPage: (url: string) => Promise<FetchResult>;
  extract: (input: ExtractInput) => Promise<ExtractResult>;
};

export async function defaultDeps(): Promise<ImportDeps> {
  if (process.env.E2E_FAKE_IMPORT === "1") {
    const fake = await import("./fake");
    return fake.fakeDeps;
  }
  return { fetchPage: (url) => fetchPage(url), extract: (input) => extractWithClaude(input) };
}

function toDraft(raw: RawRecipe, source: { url?: string; photo?: string }): RecipeDraft {
  return {
    title: raw.title,
    servings: raw.servings,
    lines: raw.lines.map(lineFromText),
    sourceUrl: source.url ?? null,
    sourcePhoto: source.photo ?? null,
  };
}

function extractError(error: Exclude<ExtractResult, { ok: true }>["error"]): ImportError {
  if (error === "not-found" || error === "refused") return "not-found";
  return error === "no-key" ? "not-configured" : "unavailable";
}

export function normaliseUrl(input: string): string | null {
  let s = input.trim();
  if (!s) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = `https://${s}`;
  try {
    const url = new URL(s);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".") && url.hostname !== "localhost") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export async function importFromUrl(input: string, deps?: ImportDeps): Promise<ImportResult> {
  const url = normaliseUrl(input);
  if (!url) return { ok: false, error: "invalid-url" };
  const d = deps ?? (await defaultDeps());
  const page = await d.fetchPage(url);
  if (!page.ok) return { ok: false, error: page.error === "invalid-url" ? "invalid-url" : "fetch-failed" };

  const fromJsonLd = extractJsonLdRecipe(page.html);
  if (fromJsonLd) {
    if (!fromJsonLd.title) fromJsonLd.title = pageTitle(page.html);
    return { ok: true, draft: toDraft(fromJsonLd, { url: page.finalUrl }) };
  }

  const text = htmlToText(page.html);
  if (text.length < 40) return { ok: false, error: "not-found" };
  const res = await d.extract({ kind: "text", text, url: page.finalUrl });
  if (!res.ok) return { ok: false, error: extractError(res.error) };
  if (!res.recipe.title) res.recipe.title = pageTitle(page.html);
  return { ok: true, draft: toDraft(res.recipe, { url: page.finalUrl }) };
}

export async function importFromPhoto(householdId: string, bytes: Buffer, deps?: ImportDeps): Promise<ImportResult> {
  if (bytes.length === 0 || bytes.length > MAX_PHOTO_BYTES) return { ok: false, error: "bad-photo" };
  const type = sniffImageType(bytes);
  if (!type) return { ok: false, error: "bad-photo" };
  const d = deps ?? (await defaultDeps());
  const photo = savePhoto(householdId, bytes, type);
  const res = await d.extract({ kind: "image", data: bytes.toString("base64"), mediaType: type });
  if (!res.ok) {
    deletePhoto(householdId, photo);
    return { ok: false, error: extractError(res.error) };
  }
  return { ok: true, draft: toDraft(res.recipe, { photo }) };
}
