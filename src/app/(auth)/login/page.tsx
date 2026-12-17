import { redirect } from "next/navigation";
import { getCurrentUser, safeNext } from "@/server/auth";
import { LoginForm } from "./LoginForm";
import { t } from "@/i18n/da";

export const metadata = { title: t("auth.login") };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (await getCurrentUser()) redirect(next ?? "/plan");
  return <LoginForm next={next} />;
}
