import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { requireMember } from "@/server/auth";
import { listLists } from "@/server/lists";
import { formatWeekRange, weekNumber } from "@/domain/weeks";
import { Card, PageHeader } from "@/components/ui";
import { t } from "@/i18n/da";

export const metadata = { title: t("list.past") };

export default async function PastListsPage() {
  const { householdId } = await requireMember();
  const lists = listLists(householdId);
  return (
    <main>
      <div className="px-5 pt-5">
        <Link href="/list" className="-ml-1 flex items-center gap-1 text-[15px] text-primary">
          <ChevronLeft size={20} aria-hidden />{t("list.title")}
        </Link>
      </div>
      <PageHeader title={t("list.past")} />
      <div className="px-5">
        {lists.length === 0 ? (
          <Card className="p-5 text-center text-[15px] text-muted">{t("list.pastEmpty")}</Card>
        ) : (
          <ul className="flex flex-col gap-2">
            {lists.map((l) => (
              <li key={l.id}>
                <Link href={`/lists/${l.id}`} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3.5">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-medium">{t("plan.week", { n: weekNumber(l.startDate) })}</span>
                    <span className="block text-xs text-muted">{formatWeekRange(l.startDate)}</span>
                  </span>
                  <span className="tnum shrink-0 text-xs text-muted">{t("list.progress", { done: l.done, total: l.total })}</span>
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
