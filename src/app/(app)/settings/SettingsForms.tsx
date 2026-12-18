"use client";

import { useActionState, useState } from "react";
import { Check, Copy, Minus, Plus, RefreshCw, Share2 } from "lucide-react";
import { regenerateInviteAction, updateSettingsAction, type FormState } from "@/app/actions/household";
import { Button } from "@/components/ui";
import { t, type I18nKey } from "@/i18n/da";

export function HouseholdSettingsForm({ householdSize, weekStart }: { householdSize: number; weekStart: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateSettingsAction, {});
  const [size, setSize] = useState(householdSize);
  return (
    <form action={action} className="flex flex-col">
      <div className="flex items-center gap-3 border-b border-line px-3.5 py-3">
        <div className="min-w-0 flex-1">
          <label htmlFor="householdSize" className="text-[15px] font-medium">{t("settings.size")}</label>
          <p className="text-xs text-muted">{t("settings.sizeHint")}</p>
        </div>
        <div className="flex items-center gap-1 rounded-[10px] bg-page p-[3px]">
          <button type="button" aria-label="−" className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface" onClick={() => setSize((s) => Math.max(1, s - 1))}><Minus size={16} aria-hidden /></button>
          <input id="householdSize" name="householdSize" inputMode="numeric" value={size} onChange={(e) => setSize(Number(e.target.value.replace(/\D/g, "")) || 0)} className="w-9 bg-transparent text-center text-base font-semibold outline-none" />
          <button type="button" aria-label="+" className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface" onClick={() => setSize((s) => Math.min(50, s + 1))}><Plus size={16} aria-hidden /></button>
        </div>
      </div>
      <div className="flex items-center gap-3 px-3.5 py-3">
        <div className="min-w-0 flex-1">
          <label htmlFor="weekStart" className="text-[15px] font-medium">{t("settings.weekStart")}</label>
          <p className="text-xs text-muted">{t("settings.weekStartHint")}</p>
        </div>
        <select id="weekStart" name="weekStart" defaultValue={weekStart} className="rounded-lg bg-page px-2 py-2 text-[15px] font-medium text-primary">
          {[1, 2, 3, 4, 5, 6, 7].map((d) => (
            <option key={d} value={d}>{t(`weekday.${d}` as I18nKey)}</option>
          ))}
        </select>
      </div>
      <div className="flex items-center justify-end gap-3 border-t border-line px-3.5 py-3">
        {state.error ? <p role="alert" className="flex-1 text-xs text-danger">{t(state.error)}</p> : null}
        {state.ok ? <p role="status" className="flex-1 text-xs text-primary">{t("settings.saved")}</p> : null}
        <Button type="submit" disabled={pending} className="min-h-10 px-5">{t("common.save")}</Button>
      </div>
    </form>
  );
}

export function InviteCard({ code, link }: { code: string; link: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(code.replace("-", ""));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard needs HTTPS or localhost */
    }
  }
  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: t("app.name"), url: link });
        return;
      } catch {
        /* user cancelled */
      }
    }
    await navigator.clipboard?.writeText(link).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <div className="flex flex-col gap-3 p-3.5">
      <p className="text-[13px] text-muted">{t("settings.inviteHint")}</p>
      <div className="flex items-center justify-between rounded-xl bg-primary-soft px-3.5 py-3">
        <span data-testid="invite-code" className="tnum text-2xl font-bold tracking-[0.15em] text-primary">{code}</span>
        <button type="button" onClick={copy} aria-label={copied ? t("settings.copied") : t("settings.copy")} className="flex h-10 w-10 items-center justify-center text-primary">
          {copied ? <Check size={20} aria-hidden /> : <Copy size={20} aria-hidden />}
        </button>
      </div>
      <div className="flex gap-2.5">
        <Button type="button" onClick={share} className="flex-1"><Share2 size={16} aria-hidden />{t("settings.shareLink")}</Button>
        <form action={regenerateInviteAction} className="flex-1">
          <Button type="submit" variant="outline" className="w-full"><RefreshCw size={16} aria-hidden />{t("settings.newCode")}</Button>
        </form>
      </div>
      <p className="text-xs text-muted">{t("settings.newCodeHint")}</p>
    </div>
  );
}
