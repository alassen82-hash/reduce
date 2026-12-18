import { notFound } from "next/navigation";
import { requireMember } from "@/server/auth";
import { getRecipe } from "@/server/recipes";
import { EditRecipe } from "./EditRecipe";

export default async function EditRecipePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { householdId } = await requireMember();
  const recipe = getRecipe(householdId, id);
  if (!recipe) notFound();
  const lines = recipe.ingredients.map((l) => ({ raw: l.raw, parsed: l.parsed, qty: l.qty, qtyLow: l.qtyLow, unit: l.unit, item: l.item, note: l.note }));
  return (
    <EditRecipe
      id={recipe.id}
      initial={{ title: recipe.title, servings: recipe.servings, lines, sourceUrl: recipe.sourceUrl, sourcePhoto: recipe.sourcePhoto }}
    />
  );
}
