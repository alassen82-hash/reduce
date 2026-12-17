"use server";

import { redirect } from "next/navigation";
import { authenticate, createAccount } from "@/server/accounts";
import { endSession, safeNext, startSession } from "@/server/auth";
import type { I18nKey } from "@/i18n/da";

export type LoginState = { error?: I18nKey; username?: string };
export type SignupState = {
  errors?: Partial<Record<"username" | "displayName" | "password", I18nKey>>;
  values?: { username: string; displayName: string };
};

export async function loginAction(_prev: LoginState, form: FormData): Promise<LoginState> {
  const username = String(form.get("username") ?? "");
  const password = String(form.get("password") ?? "");
  const res = await authenticate(username, password);
  if (!res.ok) return { error: res.error, username };
  await startSession(res.userId);
  redirect(safeNext(form.get("next")) ?? "/plan");
}

export async function signupAction(_prev: SignupState, form: FormData): Promise<SignupState> {
  const values = {
    username: String(form.get("username") ?? ""),
    displayName: String(form.get("displayName") ?? ""),
  };
  const res = await createAccount({ ...values, password: String(form.get("password") ?? "") });
  if (!res.ok) return { errors: res.errors, values };
  await startSession(res.userId);
  redirect(safeNext(form.get("next")) ?? "/onboarding");
}

export async function logoutAction(): Promise<void> {
  await endSession();
  redirect("/login");
}
