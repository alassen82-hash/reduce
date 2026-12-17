import { describe, expect, it } from "vitest";
import { roundUp } from "@/domain/rounding";

describe("roundUp (AC-32)", () => {
  it.each([
    // [base amount, dimension, expected]
    [97, "mass", 100],
    [3, "volume", 5],
    [100, "mass", 100],
    [101, "mass", 125],
    [333.3, "volume", 350],
    [999, "mass", 1000],
    [1000, "mass", 1000],
    [1010, "mass", 1100],
    [1500, "volume", 1500],
    [75, "volume", 75],
  ] as const)("%d %s → %d", (amount, dim, expected) => {
    expect(roundUp(amount, dim)).toBe(expected);
  });

  it("rounds counts up to whole numbers", () => {
    expect(roundUp(1.3, "count:stk")).toBe(2);
    expect(roundUp(3, "count:fed")).toBe(3);
    expect(roundUp(0.5, "count:dåse")).toBe(1);
  });

  it("is not fooled by floating point noise", () => {
    expect(roundUp(0.1 * 3 * 10, "count:stk")).toBe(3); // 3.0000000000000004
    expect(roundUp(150.00000000001, "mass")).toBe(150);
  });

  it("keeps zero as zero", () => {
    expect(roundUp(0, "mass")).toBe(0);
  });
});
