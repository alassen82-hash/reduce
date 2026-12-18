import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth";
import { getMembership } from "@/server/households";
import { CreateHouseholdForm, JoinHouseholdForm } from "./Forms";
import { t } from "@/i18n/da";

export const metadata = { title: t("onboarding.create") };

export default async function OnboardingPage() {
  const user = await requireUser();
  if (getMembership(user.id)) redirect("/plan");
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-6 pb-10 pt-16">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[26px] font-bold">{t("onboarding.welcome", { name: user.displayName })}</h1>
        <p className="text-[15px] text-muted">{t("onboarding.intro")}</p>
      </div>
      <CreateHouseholdForm />
      <JoinHouseholdForm />
    </main>
  );
}
