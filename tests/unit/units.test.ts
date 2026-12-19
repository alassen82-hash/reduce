import { describe, expect, it } from "vitest";
import { dimensionOf, formatAmount, formatNumber, lookupUnit, toBase, unitLabel } from "@/domain/units";

describe("lookupUnit", () => {
  it.each([
    ["g", "g"], ["gram", "g"], ["gr.", "g"], ["G", "g"],
    ["kg", "kg"], ["kilo", "kg"],
    ["dl", "dl"], ["deciliter", "dl"], ["l", "l"], ["liter", "l"], ["ml", "ml"], ["cl", "cl"],
    ["spsk", "spsk"], ["spsk.", "spsk"], ["spiseske", "spsk"], ["spiseskefulde", "spsk"],
    ["tsk", "tsk"], ["teske", "tsk"], ["knivspids", "knivspids"],
    ["stk", "stk"], ["stk.", "stk"], ["stykker", "stk"],
    ["fed", "fed"], ["dåse", "dåse"], ["dåser", "dåse"], ["pakke", "pakke"], ["pk", "pakke"],
    ["bundt", "bundt"], ["bundter", "bundt"],
    ["cup", "cup"], ["cups", "cup"], ["oz", "oz"], ["lb", "lb"], ["tbsp", "tbsp"], ["tsp", "tsp"],
  ])("%s → %s", (token, code) => {
    expect(lookupUnit(token)?.code).toBe(code);
  });

  it("returns null for non-units", () => {
    expect(lookupUnit("løg")).toBeNull();
    expect(lookupUnit("")).toBeNull();
  });
});

describe("dimensions and base conversion (AC-29, AC-30)", () => {
  it("assigns dimensions", () => {
    expect(dimensionOf("kg")).toBe("mass");
    expect(dimensionOf("spsk")).toBe("volume");
    expect(dimensionOf("fed")).toBe("count:fed");
    expect(dimensionOf("dåse")).toBe("count:dåse");
    expect(dimensionOf(null)).toBe("count:stk");
    expect(dimensionOf("stk")).toBe("count:stk");
  });

  it("converts to base units", () => {
    expect(toBase(1.5, "kg")).toEqual({ amount: 1500, dimension: "mass" });
    expect(toBase(2, "dl")).toEqual({ amount: 200, dimension: "volume" });
    expect(toBase(3, "spsk")).toEqual({ amount: 45, dimension: "volume" });
    expect(toBase(2, "tsk")).toEqual({ amount: 10, dimension: "volume" });
    expect(toBase(4, null)).toEqual({ amount: 4, dimension: "count:stk" });
  });

  it("converts US units to metric (AC-31)", () => {
    expect(toBase(1, "cup").amount).toBe(240);
    expect(toBase(2, "oz").amount).toBeCloseTo(56.7, 1);
    expect(toBase(1, "lb").amount).toBeCloseTo(453.6, 1);
    expect(toBase(1, "tbsp").amount).toBe(15);
    expect(toBase(1, "tsp").dimension).toBe("volume");
  });
});

describe("formatAmount (AC-31)", () => {
  it.each([
    [500, "mass", "500", "g"],
    [999, "mass", "999", "g"],
    [1000, "mass", "1", "kg"],
    [1500, "mass", "1,5", "kg"],
    [30, "volume", "30", "ml"],
    [100, "volume", "1", "dl"],
    [250, "volume", "2,5", "dl"],
    [700, "volume", "7", "dl"],
    [1000, "volume", "1", "l"],
    [1500, "volume", "1,5", "l"],
  ] as const)("%d %s → %s %s", (base, dim, qty, unit) => {
    expect(formatAmount(base, dim)).toEqual({ qty, unit });
  });

  it("uses Danish plural forms for count units (AC-48)", () => {
    expect(formatAmount(1, "count:dåse")).toEqual({ qty: "1", unit: "dåse" });
    expect(formatAmount(3, "count:dåse")).toEqual({ qty: "3", unit: "dåser" });
    expect(formatAmount(2, "count:pakke")).toEqual({ qty: "2", unit: "pakker" });
    expect(formatAmount(2, "count:bundt")).toEqual({ qty: "2", unit: "bundter" });
    expect(formatAmount(4, "count:stk")).toEqual({ qty: "4", unit: "stk" });
    expect(formatAmount(6, "count:fed")).toEqual({ qty: "6", unit: "fed" });
  });

  it("unitLabel picks singular/plural", () => {
    expect(unitLabel("dåse", 1)).toBe("dåse");
    expect(unitLabel("dåse", 2)).toBe("dåser");
    expect(unitLabel("g", 500)).toBe("g");
  });

  it("formats numbers with a Danish decimal comma", () => {
    expect(formatNumber(1.5)).toBe("1,5");
    expect(formatNumber(2)).toBe("2");
    expect(formatNumber(0.25)).toBe("0,25");
  });
});
