"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { CirclePlus, Minus, MoreVertical, Plus, Search, User } from "lucide-react";
import { clearDinnerAction, setDinnerAction } from "@/app/actions/plan";
import { Sheet } from "@/components/Sheet";
import { Button, buttonClass } from "@/components/ui";
import { formatLongDate, shortWeekday } from "@/domain/weeks";
import type { PlannedDay } from "@/server/plan";
import { t, type I18nKey } from "@/i18n/da";

type RecipeOption = { id: string; title: string; servings: number };

export function WeekPlan({
  days,
  recipes,
  householdSize,
  today,
  listAction,
}: {
  start: string;
  days: PlannedDay[];
  recipes: RecipeOption[];
  householdSize: number;
  today: string;
  listAction: React.ReactNode;
}) {
  const [openDate, setOpenDate] = useState<string | null>(null);
  const openDay = days.find((d) => d.date === openDate) ?? null;

  return (
    <>
      <ul className="flex flex-col gap-2 px-5">
        {days.map((d) => {
          const isToday = d.date === today;
          const dayNum = Number(d.date.slice(8, 10));
          return (
            <li key={d.date} data-testid={`day-${d.date}`}>
              {d.dinner ? (
                <div className={`flex items-center gap-3 rounded-2xl border bg-surface p-3 ${isToday ? "border-primary" : "border-line"}`}>
                  <DayLabel label={isToday ? t("plan.today") : shortWeekday(d.date)} day={dayNum} today={isToday} />
                  <button type="button" onClick={() => setOpenDate(d.date)} className="flex min-w-0 flex-1 flex-col items-start gap-1 text-left">
                    <span className="w-full truncate text-[15px] font-medium">{d.dinner.title}</span>
                    <span className="flex items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-primary">
                      <User size={11} aria-hidden />{t("common.persons", { n: d.dinner.servings })}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpenDate(d.date)}
                    aria-label={`${t("plan.change")}: ${formatLongDate(d.date)}`}
                    className="flex h-10 w-8 shrink-0 items-center justify-center text-muted"
                  >
                    <MoreVertical size={18} aria-hidden />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setOpenDate(d.date)}
                  aria-label={`${t("plan.pickDinner")}: ${formatLongDate(d.date)}`}
                  className={`flex w-full items-center gap-3 rounded-2xl border border-dashed p-3 text-left ${isToday ? "border-primary" : "border-line"}`}
                >
                  <DayLabel label={isToday ? t("plan.today") : shortWeekday(d.date)} day={dayNum} today={isToday} />
                  <span className="flex items-center gap-1.5 text-[15px] font-medium text-primary">
                    <CirclePlus size={18} aria-hidden />{t("plan.pickDinner")}
                  </span>
                </button>
              )}
            </li>
          );
        })}
      </ul>

      <div className="px-5 pt-4">
        {listAction}
      </div>

      {openDay ? (
        <PickerSheet key={openDay.date} day={openDay} recipes={recipes} householdSize={householdSize} onClose={() => setOpenDate(null)} />
      ) : null}
    </>
  );
}

function DayLabel({ label, day, today }: { label: string; day: number; today: boolean }) {
  return (
    <span className="flex w-10 shrink-0 flex-col items-center">
      <span className={`text-[11px] ${today ? "font-semibold text-primary" : "text-muted"}`}>{label}</span>
      <span className={`text-xl font-bold leading-tight ${today ? "text-primary" : ""}`}>{day}</span>
    </span>
  );
}

function PickerSheet({
  day,
  recipes,
  householdSize,
  onClose,
}: {
  day: PlannedDay;
  recipes: RecipeOption[];
  householdSize: number;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(day.dinner?.recipeId ?? null);
  const [servings, setServings] = useState(day.dinner?.servings ?? householdSize);
  const [error, setError] = useState<I18nKey | null>(null);
  const [pending, startTransition] = useTransition();
  const title = formatLongDate(day.date);

  const shown = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("da");
    return q ? recipes.filter((r) => r.title.toLocaleLowerCase("da").includes(q)) : recipes;
  }, [query, recipes]);

  const save = () =>
    startTransition(async () => {
      if (!selected) return;
      const res = await setDinnerAction(day.date, selected, servings);
      if (res.error) setError(res.error);
      else onClose();
    });

  const clear = () =>
    startTransition(async () => {
      await clearDinnerAction(day.date);
      onClose();
    });

  return (
    <Sheet open onClose={onClose} label={title}>
      <div className="flex flex-col gap-3">
        <div>
          <h2 className="text-lg font-bold">{title}</h2>
          <p className="text-[13px] text-muted">{t("plan.pickTitle")}</p>
        </div>
        {recipes.length === 0 ? (
          <div className="flex flex-col gap-3 py-2">
            <p className="text-[15px] text-muted">{t("plan.noRecipes")}</p>
            <Link href="/recipes/import" className={buttonClass("soft")}>{t("recipes.import")}</Link>
          </div>
        ) : (
          <>
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
              <input
                type="search"
                aria-label={t("common.search")}
                placeholder={t("common.search")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-11 w-full min-w-0 rounded-xl bg-page pl-9 pr-3 text-[15px]"
              />
            </div>
            <div role="radiogroup" aria-label={t("plan.pickTitle")} className="flex max-h-[38dvh] flex-col gap-1 overflow-y-auto">
              {shown.map((r) => {
                const checked = r.id === selected;
                return (
                  <button
                    key={r.id}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    onClick={() => setSelected(r.id)}
                    className={`flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-left ${checked ? "bg-primary-soft" : ""}`}
                  >
                    <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${checked ? "border-primary" : "border-line"}`}>
                      {checked ? <span className="h-2.5 w-2.5 rounded-full bg-primary" /> : null}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[15px]">{r.title}</span>
                    <span className="shrink-0 text-xs text-muted">{t("common.persons", { n: r.servings })}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-3 rounded-xl bg-page px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p id="servings-label" className="text-[15px] font-medium">{t("plan.servings")}</p>
                <p className="text-xs text-muted">{t("plan.servingsDefault", { n: householdSize })}</p>
              </div>
              <div className="flex items-center gap-1" role="group" aria-labelledby="servings-label">
                <button type="button" aria-label="−" onClick={() => setServings((s) => Math.max(1, s - 1))} className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface">
                  <Minus size={16} aria-hidden />
                </button>
                <output data-testid="servings-value" className="w-8 text-center text-base font-semibold">{servings}</output>
                <button type="button" aria-label="+" onClick={() => setServings((s) => Math.min(50, s + 1))} className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface">
                  <Plus size={16} aria-hidden />
                </button>
              </div>
            </div>
            {error ? <p role="alert" className="text-sm text-danger">{t(error)}</p> : null}
            <Button type="button" onClick={save} disabled={!selected || pending} className="h-[52px] text-base">
              {t("plan.addToPlan")}
            </Button>
          </>
        )}
        {day.dinner ? (
          <Button type="button" variant="ghost" onClick={clear} disabled={pending} className="text-danger">
            {t("plan.clear")}
          </Button>
        ) : null}
      </div>
    </Sheet>
  );
}
