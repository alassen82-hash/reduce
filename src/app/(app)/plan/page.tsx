import { redirect } from "next/navigation";
import { requireMember } from "@/server/auth";
import { today, weekStart } from "@/domain/weeks";

export default async function PlanIndex() {
  const { household } = await requireMember();
  redirect(`/plan/${weekStart(today(), household.weekStart)}`);
}
