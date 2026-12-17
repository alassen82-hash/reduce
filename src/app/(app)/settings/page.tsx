import { headers } from "next/headers";
import { LogOut } from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { requireMember } from "@/server/auth";
import { formatInviteCode, listMembers } from "@/server/households";
import { Button, Card, PageHeader, SectionTitle } from "@/components/ui";
import { HouseholdSettingsForm, InviteCard } from "./SettingsForms";
import { t } from "@/i18n/da";

export const metadata = { title: t("settings.title") };

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
}

export default async function SettingsPage() {
  const { household, householdId, user } = await requireMember();
  const members = listMembers(householdId);
  // the tailnet address is the one other members can open; fall back to the request's host
  const h = await headers();
  const tailnet = process.env.TAILNET_HOST?.trim();
  const host = tailnet || (h.get("x-forwarded-host") ?? h.get("host") ?? "127.0.0.1:3000");
  const proto = tailnet ? "https" : (h.get("x-forwarded-proto") ?? (/^(127\.0\.0\.1|localhost)(:|$)/.test(host) ? "http" : "https"));
  const link = `${proto}://${host}/join/${household.inviteCode}`;

  return (
    <main>
      <PageHeader title={t("settings.title")} />
      <div className="flex flex-col gap-5 px-5">
        <section>
          <SectionTitle>{t("settings.household")} · {household.name}</SectionTitle>
          <Card className="overflow-hidden">
            <HouseholdSettingsForm key={`${household.householdSize}-${household.weekStart}`} householdSize={household.householdSize} weekStart={household.weekStart} />
          </Card>
        </section>
        <section>
          <SectionTitle>{t("settings.invite")}</SectionTitle>
          <Card>
            <InviteCard code={formatInviteCode(household.inviteCode)} link={link} />
          </Card>
        </section>
        <section>
          <SectionTitle>{t("settings.members", { n: members.length })}</SectionTitle>
          <Card className="overflow-hidden">
            <ul>
              {members.map((m) => (
                <li key={m.userId} className="flex items-center gap-3 border-b border-line px-3.5 py-3 last:border-b-0">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-medium">{m.displayName}</p>
                    <p className="truncate text-xs text-muted">@{m.username}</p>
                  </div>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[13px] font-semibold text-primary">{initials(m.displayName)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </section>
        <form action={logoutAction}>
          <Button type="submit" variant="outline" className="w-full"><LogOut size={16} aria-hidden />{t("auth.logout")} ({user.username})</Button>
        </form>
      </div>
    </main>
  );
}
