import type { Dimension } from "./units";

// Friendly round-up of a summed base-unit amount (AC-32, plan §4.3).
// Applied after summing, so totals aren't inflated line by line.

const EPSILON = 1e-6;

function ceilTo(amount: number, step: number): number {
  const steps = amount / step;
  const nearest = Math.round(steps);
  // treat values within floating noise of a whole step as that step
  if (Math.abs(steps - nearest) < EPSILON) return nearest * step;
  return Math.ceil(steps) * step;
}

export function roundUp(amount: number, dimension: Dimension): number {
  if (amount <= 0) return 0;
  if (dimension.startsWith("count:")) return ceilTo(amount, 1);
  if (amount < 100 - EPSILON) return Math.min(ceilTo(amount, 5), 100);
  if (amount <= 1000 + EPSILON) return ceilTo(amount, 25);
  return ceilTo(amount, 100);
}
