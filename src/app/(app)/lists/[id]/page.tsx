import { notFound } from "next/navigation";
import { requireMember } from "@/server/auth";
import { getListById } from "@/server/lists";
import { formatWeekRange, weekNumber, weekStart } from "@/domain/weeks";
import { ListView } from "@/components/ListView";
import { t } from "@/i18n/da";

export const metadata = { title: t("list.title") };

export default async function PastListPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { household, householdId } = await requireMember();
  const list = getListById(householdId, id);
  if (!list) notFound();
  const aligned = weekStart(list.startDate, household.weekStart) === list.startDate;
  const subtitle = t("list.weekRange", { week: weekNumber(list.startDate), range: formatWeekRange(list.startDate) });
  return <ListView list={list} subtitle={subtitle} regenerateStart={aligned ? list.startDate : null} />;
}
