import { describe, expect, it } from "vitest";
import { AISLE_ORDER, defaultAisle, resolveAisle } from "@/domain/aisles";
import { itemKey } from "@/domain/item-key";

describe("aisles (AC-33, AC-34)", () => {
  it.each([
    ["kartoffel", "produce"], ["løg", "produce"], ["gulerod", "produce"], ["hvidløg", "produce"], ["citron", "produce"],
    ["mælk", "dairy"], ["smør", "dairy"], ["fløde", "dairy"], ["æg", "dairy"], ["parmesan", "dairy"], ["mozzarella", "dairy"],
    ["hakket svinekød", "meat"], ["kyllingebryst", "meat"], ["laks", "meat"], ["fiskefars", "meat"], ["bacon", "meat"],
    ["rugbrød", "bakery"], ["pitabrød", "bakery"],
    ["hvedemel", "pantry"], ["ris", "pantry"], ["hakkede tomater", "pantry"], ["olivenolie", "pantry"], ["karry", "pantry"], ["lasagneplader", "pantry"],
    ["frosne ærter", "frozen"],
    ["køkkenrulle", "other"], ["noget helt ukendt", "other"],
  ])("%s → %s", (name, aisle) => {
    expect(defaultAisle(itemKey(name))).toBe(aisle);
  });

  it("an override wins over the default", () => {
    const key = itemKey("smør");
    expect(resolveAisle(key, new Map([[key, "pantry"]]))).toBe("pantry");
    expect(resolveAisle(key, new Map())).toBe("dairy");
  });

  it("has a fixed store order ending with 'other'", () => {
    expect(AISLE_ORDER[0]).toBe("produce");
    expect(AISLE_ORDER.at(-1)).toBe("other");
    expect(AISLE_ORDER).toHaveLength(7);
  });
});
