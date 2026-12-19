import { describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { importFromPhoto, importFromUrl, type ImportDeps } from "@/import/import-recipe";
import type { FetchResult } from "@/import/fetch-url";
import type { ExtractResult } from "@/import/claude-extract";
import { photoFile, servePhoto } from "@/server/photos";
import { getDb, dataDir } from "@/server/db/client";
import { recipes } from "@/server/db/schema";
import { seedMember } from "./helpers";

const html = (name: string) => fs.readFileSync(path.join(import.meta.dirname, "../fixtures/html", name), "utf8");
// smallest valid JPEG header + filler
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 1)]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(100, 1)]);

function deps(fetchResult: FetchResult, extractResult?: ExtractResult) {
  const fetchPage = vi.fn(async () => fetchResult);
  const extract = vi.fn(async () => extractResult ?? ({ ok: false, error: "not-found" } as ExtractResult));
  return { deps: { fetchPage, extract } as unknown as ImportDeps, fetchPage, extract };
}

const recipeCount = () => getDb().select().from(recipes).all().length;

describe("importFromUrl (AC-11, AC-19)", () => {
  it("uses JSON-LD without calling Claude, and parses every line", async () => {
    const d = deps({ ok: true, html: html("recipe-plain.html"), finalUrl: "https://mad.test/lasagne" });
    const res = await importFromUrl("https://mad.test/lasagne", d.deps);
    expect(d.extract).not.toHaveBeenCalled();
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.draft.title).toBe("Lasagne med oksekød");
    expect(res.draft.servings).toBe(4);
    expect(res.draft.sourceUrl).toBe("https://mad.test/lasagne");
    expect(res.draft.lines[0]).toMatchObject({ raw: "500 g hakket oksekød", parsed: true, qty: 500, unit: "g", item: "hakket oksekød" });
    expect(res.draft.lines[1]).toMatchObject({ parsed: true, qty: 2, item: "løg", note: "hakket" });
    expect(recipeCount()).toBe(0);
  });

  it("falls back to Claude with the page text when there is no JSON-LD", async () => {
    const d = deps(
      { ok: true, html: html("no-recipe.html"), finalUrl: "https://mad.test/frikadeller" },
      { ok: true, recipe: { title: "Bedstemors frikadeller", servings: 4, lines: ["500 g hakket svinekød", "1 æg"] } },
    );
    const res = await importFromUrl("https://mad.test/frikadeller", d.deps);
    expect(d.extract).toHaveBeenCalledTimes(1);
    const arg = d.extract.mock.calls[0] as unknown as [{ kind: string; text: string; url: string }];
    expect(arg[0]).toMatchObject({ kind: "text", url: "https://mad.test/frikadeller" });
    expect(arg[0].text).toContain("500 g hakket svinekød");
    expect(res).toMatchObject({ ok: true, draft: { title: "Bedstemors frikadeller", servings: 4, sourceUrl: "https://mad.test/frikadeller" } });
    expect(recipeCount()).toBe(0);
  });

  it.each([
    ["not-found", "not-found"],
    ["refused", "not-found"],
    ["unavailable", "unavailable"],
    ["no-key", "not-configured"],
  ] as const)("maps Claude %s to %s", async (claudeError, expected) => {
    const d = deps({ ok: true, html: html("no-recipe.html"), finalUrl: "https://mad.test/x" }, { ok: false, error: claudeError });
    expect(await importFromUrl("https://mad.test/x", d.deps)).toEqual({ ok: false, error: expected });
    expect(recipeCount()).toBe(0);
  });

  it("refuses an invalid URL before fetching", async () => {
    const d = deps({ ok: false, error: "network" });
    expect(await importFromUrl("ftp://mad.test/x", d.deps)).toEqual({ ok: false, error: "invalid-url" });
    expect(await importFromUrl("   ", d.deps)).toEqual({ ok: false, error: "invalid-url" });
    expect(d.fetchPage).not.toHaveBeenCalled();
  });

  it("adds https:// when the scheme is missing", async () => {
    const d = deps({ ok: true, html: html("recipe-plain.html"), finalUrl: "https://mad.test/lasagne" });
    await importFromUrl("mad.test/lasagne", d.deps);
    expect(d.fetchPage).toHaveBeenCalledWith("https://mad.test/lasagne");
  });

  it.each(["blocked", "timeout", "too-large", "not-html", "http-error", "network", "too-many-redirects"] as const)(
    "reports fetch error %s as fetch-failed",
    async (error) => {
      const d = deps({ ok: false, error });
      expect(await importFromUrl("https://mad.test/x", d.deps)).toEqual({ ok: false, error: "fetch-failed" });
    },
  );
});

describe("importFromPhoto (AC-12, AC-19)", () => {
  it("saves the photo under the household and sends it to Claude", async () => {
    const m = await seedMember();
    const d = deps({ ok: false, error: "network" }, { ok: true, recipe: { title: "Boller i karry", servings: 4, lines: ["500 g hakket svinekød"] } });
    const res = await importFromPhoto(m.householdId, JPEG, d.deps);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.draft.sourcePhoto).toMatch(new RegExp(`^${m.householdId}/[0-9a-f-]{36}\\.jpg$`));
    expect(fs.existsSync(path.join(dataDir(), "photos", res.draft.sourcePhoto!))).toBe(true);
    const call = d.extract.mock.calls[0] as unknown as [{ kind: string; mediaType: string; data: string }];
    expect(call[0]).toEqual({ kind: "image", mediaType: "image/jpeg", data: JPEG.toString("base64") });
    expect(recipeCount()).toBe(0);
  });

  it("keeps PNG as PNG", async () => {
    const m = await seedMember();
    const d = deps({ ok: false, error: "network" }, { ok: true, recipe: { title: "X", servings: 2, lines: ["1 æg"] } });
    const res = await importFromPhoto(m.householdId, PNG, d.deps);
    expect(res.ok && res.draft.sourcePhoto).toMatch(/\.png$/);
  });

  it("refuses files that are not JPEG, PNG or WebP, or are over 8 MB", async () => {
    const m = await seedMember();
    const d = deps({ ok: false, error: "network" });
    expect(await importFromPhoto(m.householdId, Buffer.from("GIF89a....."), d.deps)).toEqual({ ok: false, error: "bad-photo" });
    const huge = Buffer.concat([JPEG, Buffer.alloc(8 * 1024 * 1024)]);
    expect(await importFromPhoto(m.householdId, huge, d.deps)).toEqual({ ok: false, error: "bad-photo" });
    expect(d.extract).not.toHaveBeenCalled();
  });

  it("deletes the photo again when no recipe is found", async () => {
    const m = await seedMember();
    const d = deps({ ok: false, error: "network" }, { ok: false, error: "not-found" });
    expect(await importFromPhoto(m.householdId, JPEG, d.deps)).toEqual({ ok: false, error: "not-found" });
    const dir = path.join(dataDir(), "photos", m.householdId);
    expect(fs.existsSync(dir) ? fs.readdirSync(dir) : []).toEqual([]);
  });
});

describe("photo route (AC-8)", () => {
  it("serves a photo to its own household only", async () => {
    const a = await seedMember("A");
    const b = await seedMember("B");
    const d = deps({ ok: false, error: "network" }, { ok: true, recipe: { title: "X", servings: 2, lines: ["1 æg"] } });
    const res = await importFromPhoto(a.householdId, JPEG, d.deps);
    if (!res.ok) throw new Error();
    const segments = res.draft.sourcePhoto!.split("/");

    const own = servePhoto(a.householdId, segments);
    expect(own.status).toBe(200);
    expect(own.headers.get("content-type")).toBe("image/jpeg");
    expect(Buffer.from(await own.arrayBuffer()).equals(JPEG)).toBe(true);

    expect(servePhoto(b.householdId, segments).status).toBe(404);
    expect(servePhoto(null, segments).status).toBe(404);
  });

  it.each([
    [["..", "..", "app.db"]],
    [["x", "..", "..", "app.db"]],
    [["%2e%2e", "app.db"]],
    [["only-one-segment.jpg"]],
  ])("refuses the path %j", async (segments) => {
    const a = await seedMember();
    expect(servePhoto(a.householdId, segments).status).toBe(404);
    expect(photoFile(a.householdId, segments.join("/"))).toBeNull();
  });
});
