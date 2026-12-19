import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft, ChevronRight, ListChecks, Users } from "lucide-react";
import { requireMember } from "@/server/auth";
import { getWeek } from "@/server/plan";
import { listRecipes } from "@/server/recipes";
import { getList } from "@/server/lists";
import { GenerateListButton } from "@/components/GenerateListButton";
import { buttonClass } from "@/components/ui";
import { addDays, formatWeekRange, isIsoDate, today, weekNumber, weekStart } from "@/domain/weeks";
import { WeekPlan } from "./WeekPlan";
import { t } from "@/i18n/da";

export const metadata = { title: t("plan.title") };

export default async function PlanWeekPage({ params }: { params: Promise<{ weekStart: string }> }) {
  const { weekStart: start } = await params;
  const { household, householdId } = await requireMember();
  if (!isIsoDate(start)) notFound();
  const aligned = weekStart(start, household.weekStart);
  if (aligned !== start) redirect(`/plan/${aligned}`);

  const now = today();
  const current = weekStart(now, household.weekStart);
  const days = getWeek(householdId, start);
  const recipes = listRecipes(householdId).map((r) => ({ id: r.id, title: r.title, servings: r.servings }));

  return (
    <main>
      <header className="flex flex-col gap-3 px-5 pb-3 pt-6">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-[28px] font-bold leading-tight">{t("plan.title")}</h1>
          <span className="flex min-w-0 items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-xs text-muted">
            <Users size={13} aria-hidden className="shrink-0" />
            <span data-testid="household-name" className="truncate">{household.name}</span>
          </span>
        </div>
        <nav aria-label={t("plan.week", { n: weekNumber(start) })} className="flex items-center rounded-2xl border border-line bg-surface p-1">
          <Link href={`/plan/${addDays(start, -7)}`} aria-label={t("plan.previousWeek")} className="flex h-11 w-11 items-center justify-center rounded-xl">
            <ChevronLeft size={20} aria-hidden />
          </Link>
          <div className="flex min-w-0 flex-1 flex-col items-center">
            <span data-testid="week-label" className="text-[15px] font-semibold">{t("plan.week", { n: weekNumber(start) })}</span>
            <span className="text-xs text-muted">{formatWeekRange(start)}</span>
          </div>
          <Link href={`/plan/${addDays(start, 7)}`} aria-label={t("plan.nextWeek")} className="flex h-11 w-11 items-center justify-center rounded-xl">
            <ChevronRight size={20} aria-hidden />
          </Link>
        </nav>
        {start !== current ? (
          <Link href={`/plan/${current}`} className="self-center text-[13px] font-medium text-primary">
            {t("plan.today")}
          </Link>
        ) : null}
      </header>
      <WeekPlan
        start={start}
        days={days}
        recipes={recipes}
        householdSize={household.householdSize}
        today={now}
        listAction={
          getList(householdId, start) ? (
            <Link href={`/list/${start}`} className={buttonClass("soft", "h-[52px] w-full text-base")}>
              <ListChecks size={18} aria-hidden />{t("plan.showList")}
            </Link>
          ) : (
            <GenerateListButton start={start} label={t("plan.makeList")} />
          )
        }
      />
    </main>
  );
}
