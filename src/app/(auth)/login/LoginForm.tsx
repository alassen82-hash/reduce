"use client";

import Link from "next/link";
import { useActionState } from "react";
import { loginAction, type LoginState } from "@/app/actions/auth";
import { Button, Field } from "@/components/ui";
import { t } from "@/i18n/da";

export function LoginForm({ next }: { next: string | null }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <Field id="username" name="username" label={t("auth.username")} autoComplete="username" autoCapitalize="none" required defaultValue={state.username} />
      <Field id="password" name="password" type="password" label={t("auth.password")} autoComplete="current-password" required />
      {state.error ? (
        <p role="alert" className="text-sm text-danger">
          {t(state.error)}
        </p>
      ) : null}
      <Button type="submit" disabled={pending} className="mt-2 h-[52px] text-base">
        {t("auth.login")}
      </Button>
      <p className="pt-2 text-center text-sm text-muted">
        {t("auth.newHere")}{" "}
        <Link className="font-semibold text-primary" href={next ? `/signup?next=${encodeURIComponent(next)}` : "/signup"}>
          {t("auth.signup")}
        </Link>
      </p>
    </form>
  );
}
