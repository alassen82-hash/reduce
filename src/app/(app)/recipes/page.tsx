import Link from "next/link";
import { Camera, ChevronRight, Link2, Plus, Search } from "lucide-react";
import { requireMember } from "@/server/auth";
import { listRecipes } from "@/server/recipes";
import { buttonClass, Card, PageHeader } from "@/components/ui";
import { t } from "@/i18n/da";

export const metadata = { title: t("recipes.title") };

function host(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export default async function RecipesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { householdId } = await requireMember();
  const q = (await searchParams).q?.slice(0, 100) ?? "";
  const all = listRecipes(householdId);
  const shown = q ? listRecipes(householdId, q) : all;

  return (
    <main>
      <PageHeader
        title={t("recipes.title")}
        right={
          <Link href="/recipes/import" className={buttonClass("primary", "min-h-10 rounded-full px-4 text-sm")}>
            <Plus size={16} aria-hidden />{t("recipes.import")}
          </Link>
        }
      >
        <form role="search" className="relative">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          <label htmlFor="recipe-search" className="sr-only">{t("common.search")}</label>
          <input
            id="recipe-search"
            name="q"
            type="search"
            defaultValue={q}
            placeholder={t("recipes.search", { n: all.length })}
            className="h-11 w-full min-w-0 rounded-xl border border-line bg-surface pl-10 pr-3 text-[15px]"
          />
        </form>
      </PageHeader>
      <div className="px-5">
        {shown.length === 0 ? (
          <Card className="p-5 text-center text-[15px] text-muted">{t("recipes.empty")}</Card>
        ) : (
          <ul className="flex flex-col gap-2">
            {shown.map((r) => (
              <li key={r.id}>
                <Link href={`/recipes/${r.id}`} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
                    {r.sourcePhoto ? <Camera size={18} aria-hidden /> : <Link2 size={18} aria-hidden />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium">{r.title}</span>
                    <span className="block truncate text-xs text-muted">
                      {t("common.persons", { n: r.servings })}
                      {r.sourceUrl ? ` · ${host(r.sourceUrl)}` : r.sourcePhoto ? ` · ${t("recipes.photo")}` : ""}
                    </span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
