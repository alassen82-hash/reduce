// Manual import eval (T51): real Claude calls, so it costs money and is never run in CI.
//   npm run eval:import -- [cases.json]
// Reports the line-level match rate per case and the cost per import.
import fs from "node:fs";
import path from "node:path";
import { loadEnv } from "./env";
import { extractWithClaude, type ExtractUsage } from "@/import/claude-extract";
import { fetchPage } from "@/import/fetch-url";
import { htmlToText } from "@/import/jsonld";
import { lineFromText } from "@/domain/recipe-lines";
import { itemKey } from "@/domain/item-key";
import { sniffImageType } from "@/server/photos";

// Claude Opus 5.5 list prices, USD per million tokens. Only used when OpenRouter doesn't report the cost.
const PRICE = { input: 4, output: 20 };

type Case = { name: string; photo?: string; url?: string; servings?: number | null; expected: string[] };

function lineKey(raw: string): string {
  const l = lineFromText(raw);
  return l.parsed && l.item
    ? `${l.qty ?? ""}|${l.unit ?? ""}|${itemKey(l.item)}`
    : `raw|${raw.toLowerCase().replace(/\s+/g, " ").trim()}`;
}

function matchCount(expected: string[], actual: string[]): number {
  const pool = actual.map(lineKey);
  let hits = 0;
  for (const key of expected.map(lineKey)) {
    const i = pool.indexOf(key);
    if (i >= 0) {
      hits++;
      pool.splice(i, 1);
    }
  }
  return hits;
}

async function main() {
  loadEnv();
  const file = path.resolve(process.argv[2] ?? "eval/import-cases.json");
  if (!fs.existsSync(file)) {
    console.error(`Ingen testsager: ${file}\nSe eval/README.md.`);
    process.exit(2);
  }
  const cases: Case[] = JSON.parse(fs.readFileSync(file, "utf8"));
  const base = path.dirname(file);
  let totalExpected = 0;
  let totalHits = 0;
  let totalActual = 0;
  let totalCost = 0;
  const rows: string[][] = [];

  for (const c of cases) {
    const usage: ExtractUsage[] = [];
    const onUsage = (u: ExtractUsage) => usage.push(u);
    let res;
    if (c.photo) {
      const bytes = fs.readFileSync(path.resolve(base, c.photo));
      const type = sniffImageType(bytes);
      if (!type) {
        rows.push([c.name, "billedtype ikke understøttet", "", "", ""]);
        continue;
      }
      res = await extractWithClaude({ kind: "image", data: bytes.toString("base64"), mediaType: type }, { onUsage });
    } else if (c.url) {
      const page = await fetchPage(c.url);
      if (!page.ok) {
        rows.push([c.name, `hentning fejlede: ${page.error}`, "", "", ""]);
        continue;
      }
      // always the Claude path: this eval measures pages without usable JSON-LD
      res = await extractWithClaude({ kind: "text", text: htmlToText(page.html), url: page.finalUrl }, { onUsage });
    } else {
      continue;
    }
    const cost = usage.reduce((sum, u) => sum + (u.costUsd ?? (u.inputTokens * PRICE.input + u.outputTokens * PRICE.output) / 1e6), 0);
    totalCost += cost;
    totalExpected += c.expected.length;
    if (!res.ok) {
      rows.push([c.name, `fejl: ${res.error}`, `0/${c.expected.length}`, "", `$${cost.toFixed(4)}`]);
      continue;
    }
    const hits = matchCount(c.expected, res.recipe.lines);
    totalHits += hits;
    totalActual += res.recipe.lines.length;
    const servingsOk =
      c.servings === undefined ? "" : res.recipe.servings === c.servings ? "ja" : `nej (${res.recipe.servings})`;
    rows.push([
      c.name,
      `${Math.round((hits / c.expected.length) * 100)}%`,
      `${hits}/${c.expected.length} (fik ${res.recipe.lines.length})`,
      servingsOk,
      `$${cost.toFixed(4)}`,
    ]);
  }

  const header = ["Sag", "Match", "Linjer", "Antal pers. rigtigt", "Pris"];
  const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => (r[i] ?? "").length)));
  const fmt = (r: string[]) => r.map((v, i) => (v ?? "").padEnd(widths[i]!)).join("  ");
  console.log(fmt(header));
  console.log(widths.map((w) => "-".repeat(w)).join("  "));
  rows.forEach((r) => console.log(fmt(r)));
  console.log("");
  const pct = (a: number, b: number) => (b ? ((a / b) * 100).toFixed(1) + "%" : "–");
  console.log(`Linje-recall:    ${pct(totalHits, totalExpected)} (${totalHits}/${totalExpected})`);
  console.log(`Linje-præcision: ${pct(totalHits, totalActual)} (${totalHits}/${totalActual})`);
  console.log(`Pris i alt:      $${totalCost.toFixed(4)}, gennemsnit $${(totalCost / Math.max(1, cases.length)).toFixed(4)} pr. import`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
