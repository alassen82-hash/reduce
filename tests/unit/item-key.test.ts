import { describe, expect, it } from "vitest";
import { itemKey } from "@/domain/item-key";

describe("itemKey (AC-28)", () => {
  it("ignores case and surrounding whitespace", () => {
    expect(itemKey("Løg")).toBe(itemKey("løg"));
    expect(itemKey("  MÆLK ")).toBe("mælk");
  });

  it("matches regular plurals via the lexicon", () => {
    expect(itemKey("citroner")).toBe(itemKey("citron"));
    expect(itemKey("champignoner")).toBe(itemKey("champignon"));
    expect(itemKey("æbler")).toBe(itemKey("æble"));
  });

  it("matches irregular plurals via the dictionary", () => {
    expect(itemKey("gulerødder")).toBe(itemKey("gulerod"));
    expect(itemKey("kartofler")).toBe(itemKey("kartoffel"));
    expect(itemKey("tomater")).toBe(itemKey("tomat"));
    expect(itemKey("æg")).toBe("æg");
  });

  it("does not over-merge unknown words", () => {
    expect(itemKey("mælk")).toBe("mælk");
    expect(itemKey("fløde")).toBe("fløde");
    expect(itemKey("smør")).toBe("smør");
    expect(itemKey("rødbede")).toBe("rødbede");
  });

  it("keeps different products apart", () => {
    expect(itemKey("rødløg")).not.toBe(itemKey("løg"));
    expect(itemKey("hakket oksekød")).not.toBe(itemKey("hakket svinekød"));
    expect(itemKey("cherrytomater")).not.toBe(itemKey("tomater"));
  });

  it("lemmatises the last word of multi-word names", () => {
    expect(itemKey("hakkede tomater")).toBe(itemKey("hakkede tomat"));
    expect(itemKey("Røde peberfrugter")).toBe(itemKey("røde peberfrugt"));
  });
});
