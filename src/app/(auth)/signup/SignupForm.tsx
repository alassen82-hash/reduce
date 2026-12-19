"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signupAction, type SignupState } from "@/app/actions/auth";
import { Button, Field } from "@/components/ui";
import { t } from "@/i18n/da";

export function SignupForm({ next }: { next: string | null }) {
  const [state, action, pending] = useActionState<SignupState, FormData>(signupAction, {});
  const e = state.errors ?? {};
  return (
    <form action={action} className="flex flex-col gap-3">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <Field id="displayName" name="displayName" label={t("auth.displayName")} autoComplete="name" required defaultValue={state.values?.displayName} error={e.displayName && t(e.displayName)} />
      <Field id="username" name="username" label={t("auth.username")} autoComplete="username" autoCapitalize="none" required defaultValue={state.values?.username} error={e.username && t(e.username)} hint={t("auth.usernameRules")} />
      <Field id="password" name="password" type="password" label={t("auth.password")} autoComplete="new-password" required minLength={8} error={e.password && t(e.password)} hint={t("auth.passwordRules")} />
      <Button type="submit" disabled={pending} className="mt-2 h-[52px] text-base">
        {t("auth.signup")}
      </Button>
      <p className="pt-2 text-center text-sm text-muted">
        {t("auth.haveAccount")}{" "}
        <Link className="font-semibold text-primary" href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"}>
          {t("auth.login")}
        </Link>
      </p>
    </form>
  );
}
