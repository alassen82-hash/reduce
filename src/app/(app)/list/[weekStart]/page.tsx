import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CalendarDays, History } from "lucide-react";
import { requireMember } from "@/server/auth";
import { getList } from "@/server/lists";
import { formatWeekRange, isIsoDate, weekNumber, weekStart } from "@/domain/weeks";
import { ListView } from "@/components/ListView";
import { GenerateListButton } from "@/components/GenerateListButton";
import { Card, PageHeader } from "@/components/ui";
import { t } from "@/i18n/da";

export const metadata = { title: t("list.title") };

export default async function ListWeekPage({ params }: { params: Promise<{ weekStart: string }> }) {
  const { weekStart: start } = await params;
  const { household, householdId } = await requireMember();
  if (!isIsoDate(start)) notFound();
  const aligned = weekStart(start, household.weekStart) === start;
  const list = getList(householdId, start);
  if (!list && !aligned) redirect(`/list/${weekStart(start, household.weekStart)}`);

  const subtitle = t("list.weekRange", { week: weekNumber(start), range: formatWeekRange(start) });
  if (list) return <ListView list={list} subtitle={subtitle} regenerateStart={aligned ? start : null} />;

  return (
    <main>
      <PageHeader title={t("list.title")} />
      <div className="flex flex-col gap-3 px-5">
        <p className="-mt-2 text-[13px] text-muted">{subtitle}</p>
        <Card className="flex flex-col gap-4 p-5">
          <p className="text-[15px] text-muted">{t("list.empty")}</p>
          <GenerateListButton start={start} label={t("list.generate")} />
          <Link href={`/plan/${start}`} className="flex items-center justify-center gap-2 text-sm font-medium text-primary">
            <CalendarDays size={16} aria-hidden />{t("nav.plan")}
          </Link>
        </Card>
        <Link href="/lists" className="flex items-center justify-center gap-2 py-2 text-sm font-medium text-primary">
          <History size={16} aria-hidden />{t("list.past")}
        </Link>
      </div>
    </main>
  );
}
