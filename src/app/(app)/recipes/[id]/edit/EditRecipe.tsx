"use client";

import { useRouter } from "next/navigation";
import { RecipeForm, type RecipeFormInitial } from "@/components/RecipeForm";

export function EditRecipe({ id, initial }: { id: string; initial: RecipeFormInitial }) {
  const router = useRouter();
  return <RecipeForm recipeId={id} initial={initial} onCancel={() => router.push(`/recipes/${id}`)} />;
}
