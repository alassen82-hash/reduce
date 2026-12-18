// E2E test seam (E2E_FAKE_IMPORT=1): no network, no Claude. Never used otherwise.
import type { ImportDeps } from "./import-recipe";

const JSONLD_PAGE = `<html><head><title>Lasagne</title><script type="application/ld+json">${JSON.stringify({
  "@context": "https://schema.org",
  "@type": "Recipe",
  name: "Lasagne med oksekød",
  recipeYield: "4 personer",
  recipeIngredient: ["500 g hakket oksekød", "2 løg, hakket", "1 dåse hakkede tomater", "Til saucen:", "5 dl mælk", "12 lasagneplader"],
})}</script></head><body></body></html>`;

const TEXT_PAGE = `<html><body><h1>Bedstemors frikadeller</h1><p>Til 4 personer</p><ul><li>500 g hakket svinekød</li><li>1 æg</li><li>1 dl mælk</li></ul></body></html>`;

export const fakeDeps: ImportDeps = {
  async fetchPage(url) {
    if (url.includes("fejl")) return { ok: false, error: "network" };
    if (url.includes("ingen-opskrift")) return { ok: true, html: "<html><body><p>Her er ingen opskrift, kun en lang tekst om alt muligt andet.</p></body></html>", finalUrl: url };
    if (url.includes("uden-jsonld")) return { ok: true, html: TEXT_PAGE, finalUrl: url };
    return { ok: true, html: JSONLD_PAGE, finalUrl: url };
  },
  async extract(input) {
    if (input.kind === "text") {
      if (!input.text.includes("frikadeller")) return { ok: false, error: "not-found" };
      return { ok: true, recipe: { title: "Bedstemors frikadeller", servings: 4, lines: ["500 g hakket svinekød", "1 æg", "1 dl mælk"] } };
    }
    return {
      ok: true,
      recipe: { title: "Boller i karry", servings: null, lines: ["500 g hakket svinekød", "2 spsk karry", "1 dåse kokosmælk"] },
    };
  },
};
