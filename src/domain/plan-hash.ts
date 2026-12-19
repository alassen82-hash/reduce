// Fingerprint of everything a week's grocery list is generated from (AC-36).

import { createHash } from "node:crypto";

export type PlanHashInput = {
  dinners: { date: string; recipeId: string; servings: number; recipeUpdatedAt: string }[];
  staples: string[];
  overrides: [string, string][];
};

export function planHash(input: PlanHashInput): string {
  const canonical = {
    dinners: input.dinners
      .map((d) => [d.date, d.recipeId, d.servings, d.recipeUpdatedAt])
      .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
    staples: [...input.staples].sort(),
    overrides: [...input.overrides].sort((a, b) => a[0].localeCompare(b[0])),
  };
  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}
