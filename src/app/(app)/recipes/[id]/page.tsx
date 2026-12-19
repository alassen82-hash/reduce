import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ExternalLink, Pencil } from "lucide-react";
import { requireMember } from "@/server/auth";
import { getRecipe } from "@/server/recipes";
import { buttonClass, Card, SectionTitle } from "@/components/ui";
import { DeleteRecipe } from "./DeleteRecipe";
import { t } from "@/i18n/da";

export default async function RecipePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { householdId } = await requireMember();
  const recipe = getRecipe(householdId, id);
  if (!recipe) notFound();

  return (
    <main className="flex flex-col gap-4 px-5 pb-8 pt-5">
      <Link href="/recipes" className="-ml-1 flex items-center gap-1 text-[15px] text-primary">
        <ChevronLeft size={20} aria-hidden />{t("recipes.title")}
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="text-[26px] font-bold leading-tight">{recipe.title}</h1>
        <p className="text-sm text-muted">{t("common.persons", { n: recipe.servings })}</p>
      </div>

      {recipe.sourceUrl ? (
        <a href={recipe.sourceUrl} target="_blank" rel="noreferrer noopener" className="flex min-w-0 items-center gap-2 rounded-xl bg-primary-soft px-3 py-2.5 text-sm text-primary">
          <ExternalLink size={16} aria-hidden className="shrink-0" />
          <span className="truncate">{t("recipes.source")}: {recipe.sourceUrl.replace(/^https?:\/\/(www\.)?/, "")}</span>
        </a>
      ) : null}
      {recipe.sourcePhoto ? (
        <a href={`/photos/${recipe.sourcePhoto}`} target="_blank" className="block overflow-hidden rounded-2xl border border-line">
          {/* eslint-disable-next-line @next/next/no-img-element -- private, auth-checked route */}
          <img src={`/photos/${recipe.sourcePhoto}`} alt={t("recipes.photo")} className="max-h-72 w-full object-cover" />
        </a>
      ) : null}

      <section>
        <SectionTitle>{t("recipes.ingredients")}</SectionTitle>
        <Card>
          <ul>
            {recipe.ingredients.map((l) => (
              <li key={l.id} className={`border-b border-line px-3.5 py-2.5 text-[15px] last:border-b-0 ${l.parsed ? "" : "text-muted italic"}`}>
                {l.raw}
              </li>
            ))}
          </ul>
        </Card>
      </section>

      <div className="flex flex-col gap-2.5">
        <Link href={`/recipes/${recipe.id}/edit`} className={buttonClass("soft", "w-full")}>
          <Pencil size={16} aria-hidden />{t("recipes.edit")}
        </Link>
        <DeleteRecipe id={recipe.id} />
      </div>
    </main>
  );
}
