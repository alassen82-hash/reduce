"use server";

import { revalidatePath } from "next/cache";
import { requireMember } from "@/server/auth";
import { clearDinner, setDinner } from "@/server/plan";
import type { I18nKey } from "@/i18n/da";

export async function setDinnerAction(date: string, recipeId: string, servings: number | null): Promise<{ error?: I18nKey }> {
  const { householdId } = await requireMember();
  const res = setDinner(householdId, { date: String(date), recipeId: String(recipeId), servings: servings === null ? null : Number(servings) });
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  return {};
}

export async function clearDinnerAction(date: string): Promise<void> {
  const { householdId } = await requireMember();
  clearDinner(householdId, String(date));
  revalidatePath("/", "layout");
}
