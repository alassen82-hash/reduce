"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireMember } from "@/server/auth";
import { importFromPhoto, importFromUrl, type ImportResult } from "@/import/import-recipe";
import { deleteRecipe, saveRecipe, updateRecipe, type RecipeErrors } from "@/server/recipes";

export async function importUrlAction(url: string): Promise<ImportResult> {
  await requireMember();
  return importFromUrl(String(url ?? ""));
}

export async function importPhotoAction(form: FormData): Promise<ImportResult> {
  const { householdId } = await requireMember();
  const file = form.get("photo");
  if (!(file instanceof File)) return { ok: false, error: "bad-photo" };
  return importFromPhoto(householdId, Buffer.from(await file.arrayBuffer()));
}

export async function saveRecipeAction(input: unknown): Promise<{ errors: RecipeErrors }> {
  const { householdId, user } = await requireMember();
  const res = saveRecipe(householdId, user.id, input);
  if (!res.ok) return { errors: res.errors };
  revalidatePath("/recipes");
  redirect(`/recipes/${res.id}`);
}

export async function updateRecipeAction(id: string, input: unknown): Promise<{ errors: RecipeErrors }> {
  const { householdId } = await requireMember();
  const res = updateRecipe(householdId, String(id), input);
  if (!res.ok) {
    if ("notFound" in res) redirect("/recipes");
    return { errors: res.errors };
  }
  revalidatePath("/", "layout");
  redirect(`/recipes/${id}`);
}

export async function deleteRecipeAction(id: string, confirm: boolean): Promise<{ needsConfirm: true; dates: string[] }> {
  const { householdId } = await requireMember();
  const res = deleteRecipe(householdId, String(id), confirm === true);
  if (!res.ok && "needsConfirm" in res) return { needsConfirm: true, dates: res.dates };
  revalidatePath("/", "layout");
  redirect("/recipes");
}
