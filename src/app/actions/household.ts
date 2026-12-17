"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireMember, requireUser } from "@/server/auth";
import { createHousehold, joinHousehold, regenerateInvite, updateSettings } from "@/server/households";
import type { I18nKey } from "@/i18n/da";

export type FormState = { error?: I18nKey; ok?: boolean };

export async function createHouseholdAction(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const res = await createHousehold(user.id, { name: String(form.get("name") ?? "") });
  if (!res.ok) return { error: res.error };
  redirect("/plan");
}

export async function joinHouseholdAction(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const res = await joinHousehold(user.id, String(form.get("code") ?? ""));
  if (!res.ok) return { error: res.error };
  redirect("/plan");
}

export async function regenerateInviteAction(): Promise<void> {
  const { householdId } = await requireMember();
  regenerateInvite(householdId);
  revalidatePath("/settings");
}

export async function updateSettingsAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { householdId } = await requireMember();
  const res = updateSettings(householdId, {
    householdSize: Number(form.get("householdSize")),
    weekStart: Number(form.get("weekStart")),
  });
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  return { ok: true };
}
