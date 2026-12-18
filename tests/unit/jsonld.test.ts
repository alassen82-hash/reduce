import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { extractJsonLdRecipe, htmlToText, parseYield } from "@/import/jsonld";

const fixture = (name: string) => fs.readFileSync(path.join(__dirname, "../fixtures/html", name), "utf8");

describe("extractJsonLdRecipe (AC-11)", () => {
  it("reads a plain Recipe block next to other JSON-LD", () => {
    const r = extractJsonLdRecipe(fixture("recipe-plain.html"));
    expect(r).toEqual({
      title: "Lasagne med oksekød",
      servings: 4,
      lines: [
        "500 g hakket oksekød", "2 løg, hakket", "3 fed hvidløg", "1 dåse hakkede tomater", "2 spsk tomatpuré",
        "12 lasagneplader", "5 dl mælk", "100 g revet mozzarella", "salt og peber",
      ],
    });
  });

  it("finds a Recipe inside @graph, decodes entities and strips tags", () => {
    const r = extractJsonLdRecipe(fixture("recipe-graph.html"));
    expect(r?.title).toBe("Kylling i karry & ris");
    expect(r?.servings).toBe(4);
    expect(r?.lines).toEqual([
      "600 g kyllingebryst", "1 ½ dl kokosmælk", "2 tsk karry", "1 løg", "3 gulerødder", "2 dl ris", "½ bundt koriander",
    ]);
  });

  it("handles an array of objects, a @type array, a yield sentence, bad JSON in another block and blank lines", () => {
    const r = extractJsonLdRecipe(fixture("recipe-yield-text.html"));
    expect(r).toEqual({ title: "Fiskefrikadeller med remoulade", servings: 6, lines: ["500 g fiskefars", "1 æg", "2 spsk mel", "2 dl remoulade"] });
  });

  it("returns null when the page has no Recipe", () => {
    expect(extractJsonLdRecipe(fixture("no-recipe.html"))).toBeNull();
  });

  it("returns null for a Recipe without ingredients", () => {
    const html = `<script type="application/ld+json">{"@type":"Recipe","name":"Tom","recipeIngredient":[]}</script>`;
    expect(extractJsonLdRecipe(html)).toBeNull();
  });

  it("accepts the legacy `ingredients` property", () => {
    const html = `<script type='application/ld+json'>{"@type":"Recipe","name":"Gammel","ingredients":["1 kg kartofler"]}</script>`;
    expect(extractJsonLdRecipe(html)).toEqual({ title: "Gammel", servings: null, lines: ["1 kg kartofler"] });
  });
});

describe("parseYield", () => {
  it.each([
    [4, 4], ["4", 4], ["4 personer", 4], ["Til 6 personer", 6], [["4", "4 portioner"], 4], ["2-3 pers.", 3],
    ["4–6", 6], ["", null], [null, null], ["mange", null], [0, null], ["0", null],
  ])("%j → %j", (input, expected) => expect(parseYield(input)).toBe(expected));
});

describe("htmlToText (Claude fallback input)", () => {
  it("drops scripts, styles, nav and footer, and keeps readable lines", () => {
    const text = htmlToText(fixture("no-recipe.html"));
    expect(text).toContain("Bedstemors frikadeller");
    expect(text).toContain("500 g hakket svinekød");
    expect(text).toContain("1 æg");
    expect(text).toContain("Rør farsen & steg dem.");
    expect(text).not.toContain("dataLayer");
    expect(text).not.toContain("font-family");
    expect(text).not.toContain("Cookies");
    expect(text).not.toContain("Forside");
    expect(text.split("\n")).toContain("1 løg, revet");
  });

  it("caps the length", () => {
    const html = `<p>${"ord ".repeat(20000)}</p>`;
    expect(htmlToText(html, 1000).length).toBeLessThanOrEqual(1000);
  });
});
