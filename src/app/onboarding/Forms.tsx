"use client";

import { useActionState } from "react";
import { Home, KeyRound } from "lucide-react";
import { createHouseholdAction, joinHouseholdAction, type FormState } from "@/app/actions/household";
import { Button, Card, Field } from "@/components/ui";
import { t } from "@/i18n/da";

export function CreateHouseholdForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createHouseholdAction, {});
  return (
    <Card className="flex flex-col gap-3 p-4">
      <h2 className="flex items-center gap-2 text-base font-semibold"><Home size={18} className="text-primary" aria-hidden />{t("onboarding.create")}</h2>
      <form action={action} className="flex flex-col gap-3">
        <Field id="household-name" name="name" label={t("onboarding.householdName")} required error={state.error && t(state.error)} />
        <Button type="submit" disabled={pending}>{t("onboarding.createButton")}</Button>
      </form>
    </Card>
  );
}

export function JoinHouseholdForm({ initialCode = "" }: { initialCode?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(joinHouseholdAction, {});
  return (
    <Card className="flex flex-col gap-3 p-4">
      <h2 className="flex items-center gap-2 text-base font-semibold"><KeyRound size={18} className="text-primary" aria-hidden />{t("onboarding.haveCode")}</h2>
      <form action={action} className="flex flex-col gap-3">
        <Field id="invite-code" name="code" label={t("settings.invite")} defaultValue={initialCode} autoCapitalize="characters" autoComplete="off" className="tracking-[0.2em]" required error={state.error && t(state.error)} />
        <Button type="submit" variant="soft" disabled={pending}>{t("onboarding.join")}</Button>
      </form>
    </Card>
  );
}
