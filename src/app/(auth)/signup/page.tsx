import { redirect } from "next/navigation";
import { getCurrentUser, safeNext } from "@/server/auth";
import { SignupForm } from "./SignupForm";
import { t } from "@/i18n/da";

export const metadata = { title: t("auth.signup") };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (await getCurrentUser()) redirect(next ?? "/plan");
  return <SignupForm next={next} />;
}
