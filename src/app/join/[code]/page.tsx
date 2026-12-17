import Link from "next/link";
import { requireUser } from "@/server/auth";
import { findHouseholdByCode, formatInviteCode, getMembership } from "@/server/households";
import { JoinHouseholdForm } from "@/app/onboarding/Forms";
import { ErrorBox } from "@/components/ui";
import { t } from "@/i18n/da";

export const metadata = { title: t("join.title") };

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const user = await requireUser();
  const household = findHouseholdByCode(code);
  const alreadyMember = getMembership(user.id);
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-6 pb-10 pt-16">
      <h1 className="text-[26px] font-bold">{t("join.title")}</h1>
      {alreadyMember ? (
        <>
          <ErrorBox title={t("household.alreadyMember")} />
          <Link className="font-semibold text-primary" href="/plan">{t("nav.plan")}</Link>
        </>
      ) : household ? (
        <>
          <p className="text-[15px] text-muted">{t("join.body", { name: household.name })}</p>
          <JoinHouseholdForm initialCode={formatInviteCode(household.inviteCode)} />
        </>
      ) : (
        <>
          <ErrorBox title={t("household.invalidCode")} />
          <JoinHouseholdForm />
        </>
      )}
    </main>
  );
}

