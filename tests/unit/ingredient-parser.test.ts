import { describe, expect, it } from "vitest";
import { parseIngredient } from "@/domain/ingredient-parser";

type Expected = { qty: number | null; qtyLow?: number | null; unit: string | null; item: string; note?: string | null };

const cases: [string, Expected][] = [
  // plain quantities and units (AC-13)
  ["500 g hakket svinekød", { qty: 500, unit: "g", item: "hakket svinekød" }],
  ["500 g hakket oksekød", { qty: 500, unit: "g", item: "hakket oksekød" }],
  ["1 kg kartofler", { qty: 1, unit: "kg", item: "kartofler" }],
  ["2 dl mælk", { qty: 2, unit: "dl", item: "mælk" }],
  ["1 l bouillon", { qty: 1, unit: "l", item: "bouillon" }],
  ["250 ml fløde", { qty: 250, unit: "ml", item: "fløde" }],
  ["3 spsk hvedemel", { qty: 3, unit: "spsk", item: "hvedemel" }],
  ["3 spsk. olie", { qty: 3, unit: "spsk", item: "olie" }],
  ["2 tsk salt", { qty: 2, unit: "tsk", item: "salt" }],
  ["1 knivspids muskat", { qty: 1, unit: "knivspids", item: "muskat" }],
  ["2 fed hvidløg", { qty: 2, unit: "fed", item: "hvidløg" }],
  ["4 stk. kyllingebryst", { qty: 4, unit: "stk", item: "kyllingebryst" }],
  ["1 dåse hakkede tomater", { qty: 1, unit: "dåse", item: "hakkede tomater" }],
  ["2 dåser kokosmælk", { qty: 2, unit: "dåse", item: "kokosmælk" }],
  ["1 pakke lasagneplader", { qty: 1, unit: "pakke", item: "lasagneplader" }],
  ["1 bundt persille", { qty: 1, unit: "bundt", item: "persille" }],
  ["2 skiver rugbrød", { qty: 2, unit: "skive", item: "rugbrød" }],
  ["1 glas syltede agurker", { qty: 1, unit: "glas", item: "syltede agurker" }],
  ["40 cl vand", { qty: 40, unit: "cl", item: "vand" }],
  // no unit → count
  ["1 æg", { qty: 1, unit: null, item: "æg" }],
  ["3 gulerødder", { qty: 3, unit: null, item: "gulerødder" }],
  ["1 løg", { qty: 1, unit: null, item: "løg" }],
  // case and whitespace
  ["  2   DL   Fløde  ", { qty: 2, unit: "dl", item: "Fløde" }],
  ["500 G mel", { qty: 500, unit: "g", item: "mel" }],
  // fractions and decimals
  ["½ tsk peber", { qty: 0.5, unit: "tsk", item: "peber" }],
  ["1½ dl fløde", { qty: 1.5, unit: "dl", item: "fløde" }],
  ["1 ½ dl fløde", { qty: 1.5, unit: "dl", item: "fløde" }],
  ["1/2 citron", { qty: 0.5, unit: null, item: "citron" }],
  ["1 1/2 dl ris", { qty: 1.5, unit: "dl", item: "ris" }],
  ["1,5 kg kartofler", { qty: 1.5, unit: "kg", item: "kartofler" }],
  ["0.5 l mælk", { qty: 0.5, unit: "l", item: "mælk" }],
  ["¼ tsk chili", { qty: 0.25, unit: "tsk", item: "chili" }],
  ["¾ dl vand", { qty: 0.75, unit: "dl", item: "vand" }],
  ["⅓ dl eddike", { qty: 1 / 3, unit: "dl", item: "eddike" }],
  // attached units
  ["500g hakket oksekød", { qty: 500, unit: "g", item: "hakket oksekød" }],
  ["2dl mælk", { qty: 2, unit: "dl", item: "mælk" }],
  ["1½dl fløde", { qty: 1.5, unit: "dl", item: "fløde" }],
  // ranges keep the upper bound (AC-44)
  ["2-3 fed hvidløg", { qty: 3, qtyLow: 2, unit: "fed", item: "hvidløg" }],
  ["2–3 fed hvidløg", { qty: 3, qtyLow: 2, unit: "fed", item: "hvidløg" }],
  ["2 - 3 spsk olie", { qty: 3, qtyLow: 2, unit: "spsk", item: "olie" }],
  ["1-1,5 kg kartofler", { qty: 1.5, qtyLow: 1, unit: "kg", item: "kartofler" }],
  ["2 til 3 gulerødder", { qty: 3, qtyLow: 2, unit: null, item: "gulerødder" }],
  // words for numbers and approximations
  ["en håndfuld basilikum", { qty: 1, unit: "håndfuld", item: "basilikum" }],
  ["et æg", { qty: 1, unit: null, item: "æg" }],
  ["en halv citron", { qty: 0.5, unit: null, item: "citron" }],
  ["ca. 1 kg kartofler", { qty: 1, unit: "kg", item: "kartofler" }],
  ["ca 300 g champignon", { qty: 300, unit: "g", item: "champignon" }],
  // prep notes (AC-14)
  ["1 løg, finthakket", { qty: 1, unit: null, item: "løg", note: "finthakket" }],
  ["2 fed hvidløg, presset", { qty: 2, unit: "fed", item: "hvidløg", note: "presset" }],
  ["1 løg finthakket", { qty: 1, unit: null, item: "løg", note: "finthakket" }],
  ["2 gulerødder skåret i tern", { qty: 2, unit: null, item: "gulerødder", note: "skåret i tern" }],
  ["1 rødløg i tynde skiver", { qty: 1, unit: null, item: "rødløg", note: "i tynde skiver" }],
  ["50 g smør til stegning", { qty: 50, unit: "g", item: "smør", note: "til stegning" }],
  ["1 finthakket løg", { qty: 1, unit: null, item: "løg", note: "finthakket" }],
  ["100 g parmesan, revet", { qty: 100, unit: "g", item: "parmesan", note: "revet" }],
  ["1 dåse hakkede tomater (400 g)", { qty: 1, unit: "dåse", item: "hakkede tomater", note: "400 g" }],
  ["2 store løg", { qty: 2, unit: null, item: "løg", note: "store" }],
  ["1 lille squash", { qty: 1, unit: null, item: "squash", note: "lille" }],
  // no quantity
  ["salt og peber efter smag", { qty: null, unit: null, item: "salt og peber", note: "efter smag" }],
  ["peber", { qty: null, unit: null, item: "peber" }],
  ["olivenolie til stegning", { qty: null, unit: null, item: "olivenolie", note: "til stegning" }],
  ["frisk timian", { qty: null, unit: null, item: "frisk timian" }],
  // bullets
  ["- 2 dl mælk", { qty: 2, unit: "dl", item: "mælk" }],
  ["• 1 æg", { qty: 1, unit: null, item: "æg" }],
  // US units are recognised (converted later, AC-31)
  ["1 cup flour", { qty: 1, unit: "cup", item: "flour" }],
  ["2 tbsp butter", { qty: 2, unit: "tbsp", item: "butter" }],
];

describe("parseIngredient (AC-13, AC-14, AC-44)", () => {
  it.each(cases)("%s", (raw, expected) => {
    const r = parseIngredient(raw);
    expect(r.parsed, JSON.stringify(r)).toBe(true);
    if (!r.parsed) return;
    if (expected.qty === null) expect(r.qty).toBeNull();
    else expect(r.qty).toBeCloseTo(expected.qty, 6);
    expect(r.qtyLow ?? null).toEqual(expected.qtyLow ?? null);
    expect(r.unit).toBe(expected.unit);
    expect(r.item).toBe(expected.item);
    expect(r.note ?? null).toBe(expected.note ?? null);
    expect(r.raw).toBe(raw);
  });
});

describe("unparseable lines are kept verbatim (AC-18)", () => {
  it.each([
    "Til saucen:",
    "Fyld:",
    "",
    "   ",
    "2 dl",
    "500 g",
    "Kartofler 1 kg",
    "Server med 2 stk. brød og en god salat ved siden af, gerne med dressing",
  ])("%j → parsed:false", (raw) => {
    const r = parseIngredient(raw);
    expect(r.parsed).toBe(false);
    expect(r.raw).toBe(raw);
  });
});
