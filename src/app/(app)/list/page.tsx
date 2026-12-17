import { redirect } from "next/navigation";
import { requireMember } from "@/server/auth";
import { today, weekStart } from "@/domain/weeks";

export default async function ListIndex() {
  const { household } = await requireMember();
  redirect(`/list/${weekStart(today(), household.weekStart)}`);
}
