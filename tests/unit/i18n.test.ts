import { describe, expect, it } from "vitest";
import { da, t } from "@/i18n/da";

describe("i18n/da (AC-43)", () => {
  it("has only non-empty string values", () => {
    const entries = Object.entries(da);
    expect(entries.length).toBeGreaterThan(50);
    for (const [key, value] of entries) {
      expect(typeof value, key).toBe("string");
      expect((value as string).trim().length, key).toBeGreaterThan(0);
    }
  });

  it("t() returns the Danish string", () => {
    expect(t("nav.plan")).toBe("Plan");
    expect(t("list.title")).toBe("Indkøbsliste");
  });

  it("t() interpolates {placeholders}", () => {
    expect(t("list.progress", { done: 3, total: 24 })).toBe("3 af 24");
  });

  it("t() throws on unknown keys", () => {
    // @ts-expect-error unknown key on purpose
    expect(() => t("does.not.exist")).toThrow(/Unknown i18n key/);
  });
});
