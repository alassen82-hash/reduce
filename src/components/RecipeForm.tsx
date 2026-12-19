"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, Camera, ChevronLeft, Link2, Plus, Trash2, X } from "lucide-react";
import { saveRecipeAction, updateRecipeAction } from "@/app/actions/recipes";
import { lineFromText, type DraftLine } from "@/domain/recipe-lines";
import { formatNumber } from "@/domain/units";
import { Button } from "./ui";
import { t } from "@/i18n/da";
import type { RecipeErrors } from "@/server/recipes";

type Row = {
  key: number;
  mode: "fields" | "text";
  raw: string;
  qty: string;
  unit: string;
  item: string;
  note: string;
};

let nextKey = 1;

function toRow(line: DraftLine): Row {
  if (line.parsed && line.item) {
    return {
      key: nextKey++,
      mode: "fields",
      raw: line.raw,
      qty: line.qty !== null ? formatNumber(line.qty) : "",
      unit: line.unit ?? "",
      item: line.item,
      note: line.note ?? "",
    };
  }
  return { key: nextKey++, mode: "text", raw: line.raw, qty: "", unit: "", item: "", note: "" };
}

export type RecipeFormInitial = {
  title: string;
  servings: number | null;
  lines: DraftLine[];
  sourceUrl: string | null;
  sourcePhoto: string | null;
};

function sourceLabel(url: string): string {
  try {
    const u = new URL(url);
    return (u.hostname.replace(/^www\./, "") + u.pathname).replace(/\/$/, "");
  } catch {
    return url;
  }
}

export function RecipeForm({
  initial,
  recipeId,
  onCancel,
}: {
  initial: RecipeFormInitial;
  /** set when editing a saved recipe */
  recipeId?: string;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(initial.title);
  const [servings, setServings] = useState(initial.servings ? String(initial.servings) : "");
  const [rows, setRows] = useState<Row[]>(() => initial.lines.map(toRow));
  const [errors, setErrors] = useState<RecipeErrors>({});
  const [pending, startTransition] = useTransition();

  const failed = rows.filter((r) => r.mode === "text" && r.raw.trim() && !lineFromText(r.raw).parsed).length;
  const lineCount = rows.filter((r) => (r.mode === "fields" ? r.item.trim() : r.raw.trim())).length;

  const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const remove = (key: number) => setRows((rs) => rs.filter((r) => r.key !== key));

  /** re-parse a text line when the member leaves it (AC-18) */
  const reparse = (row: Row) => {
    if (!row.raw.trim()) return;
    const line = lineFromText(row.raw);
    if (line.parsed && line.item) update(row.key, { ...toRow(line), key: row.key });
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(servings.trim());
    const clientErrors: RecipeErrors = {};
    if (!title.trim()) clientErrors.title = "review.titleRequired";
    if (!Number.isInteger(n) || n <= 0) clientErrors.servings = "review.servingsRequired";
    if (lineCount === 0) clientErrors.lines = "review.linesRequired";
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length) {
      document.getElementById(clientErrors.servings ? "recipe-servings" : "recipe-title")?.focus();
      return;
    }
    const input = {
      title,
      servings: n,
      sourceUrl: initial.sourceUrl,
      sourcePhoto: initial.sourcePhoto,
      lines: rows.map((r) => (r.mode === "fields" ? { qty: r.qty, unit: r.unit, item: r.item, note: r.note } : { raw: r.raw })),
    };
    startTransition(async () => {
      const res = recipeId ? await updateRecipeAction(recipeId, input) : await saveRecipeAction(input);
      if (res?.errors) setErrors(res.errors);
    });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 px-5 pb-8 pt-5">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onCancel} aria-label={t("common.back")} className="-ml-2 flex h-10 w-10 items-center justify-center text-ink">
          <ChevronLeft size={22} aria-hidden />
        </button>
        <h1 className="min-w-0 flex-1 truncate text-lg font-semibold">{recipeId ? t("review.editTitle") : t("review.title")}</h1>
        <button type="button" onClick={onCancel} className="px-1 text-[15px] text-muted">
          {t("common.cancel")}
        </button>
      </div>

      {initial.sourceUrl ? (
        <a href={initial.sourceUrl} target="_blank" rel="noreferrer noopener" className="flex min-w-0 items-center gap-2 rounded-[10px] bg-primary-soft px-3 py-2 text-[13px] text-primary">
          <Link2 size={14} aria-hidden className="shrink-0" />
          <span className="truncate">{sourceLabel(initial.sourceUrl)}</span>
        </a>
      ) : initial.sourcePhoto ? (
        <div className="flex items-center gap-3 rounded-[10px] bg-primary-soft p-2 text-[13px] text-primary">
          {/* eslint-disable-next-line @next/next/no-img-element -- private, auth-checked route */}
          <img src={`/photos/${initial.sourcePhoto}`} alt="" className="h-12 w-12 rounded-md object-cover" />
          <span className="flex items-center gap-1.5"><Camera size={14} aria-hidden />{t("review.photoSource")}</span>
        </div>
      ) : null}

      <div className="flex gap-2.5">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor="recipe-title" className="text-xs text-muted">{t("review.recipeTitle")}</label>
          <input
            id="recipe-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-invalid={errors.title ? true : undefined}
            className={`h-12 w-full min-w-0 rounded-xl border bg-surface px-3 text-[15px] ${errors.title ? "border-danger" : "border-line"}`}
          />
        </div>
        <div className="flex w-[84px] shrink-0 flex-col gap-1">
          <label htmlFor="recipe-servings" className="text-xs text-muted">{t("review.servings")}</label>
          <input
            id="recipe-servings"
            inputMode="numeric"
            value={servings}
            onChange={(e) => setServings(e.target.value)}
            aria-invalid={errors.servings ? true : undefined}
            aria-describedby={errors.servings ? "servings-error" : undefined}
            className={`h-12 w-full rounded-xl border bg-surface px-3 text-[15px] ${errors.servings ? "border-danger" : "border-line"}`}
          />
        </div>
      </div>
      {errors.title ? <p role="alert" className="-mt-2 text-xs text-danger">{t(errors.title)}</p> : null}
      {errors.servings ? <p id="servings-error" role="alert" className="-mt-2 text-xs text-danger">{t(errors.servings)}</p> : null}

      <section className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">{t("review.ingredients", { n: lineCount })}</h2>
          {failed ? <span className="text-xs font-medium text-accent-ink">{t("review.needsCheck", { n: failed })}</span> : null}
        </div>
        <ul className="overflow-hidden rounded-2xl border border-line bg-surface">
          {rows.map((row, i) => {
            const label = t("review.line", { n: i + 1 });
            const unparsed = row.mode === "text" && row.raw.trim() !== "" && !lineFromText(row.raw).parsed;
            if (row.mode === "text") {
              return (
                <li key={row.key} data-testid="review-line" data-unparsed={unparsed || undefined} className={`flex flex-col gap-1.5 border-b border-line p-3 last:border-b-0 ${unparsed ? "bg-accent-soft" : ""}`}>
                  {unparsed ? (
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-accent-ink">
                      <AlertTriangle size={14} aria-hidden />
                      <span className="flex-1">{t("review.unparsed")}</span>
                      <button type="button" onClick={() => remove(row.key)} aria-label={`${t("review.removeLine")} ${i + 1}`} className="flex h-8 w-8 items-center justify-center">
                        <Trash2 size={15} aria-hidden />
                      </button>
                    </div>
                  ) : null}
                  <div className="flex items-center gap-2">
                    <input
                      aria-label={label}
                      value={row.raw}
                      onChange={(e) => update(row.key, { raw: e.target.value })}
                      onBlur={() => reparse(row)}
                      autoFocus={!row.raw && i === rows.length - 1 && i > 0}
                      placeholder="fx 2 dl fløde"
                      className={`h-10 min-w-0 flex-1 rounded-lg border bg-surface px-2.5 text-[15px] ${unparsed ? "border-accent" : "border-line"}`}
                    />
                    {!unparsed ? (
                      <button type="button" onClick={() => remove(row.key)} aria-label={`${t("review.removeLine")} ${i + 1}`} className="flex h-9 w-9 shrink-0 items-center justify-center text-muted">
                        <X size={18} aria-hidden />
                      </button>
                    ) : null}
                  </div>
                  {unparsed ? <p className="text-xs text-accent-ink">{t("review.unparsedHint")}</p> : null}
                </li>
              );
            }
            return (
              <li key={row.key} data-testid="review-line" className="flex items-center gap-2 border-b border-line px-3 py-2 last:border-b-0">
                <input aria-label={`${t("review.quantity")} ${i + 1}`} inputMode="decimal" value={row.qty} onChange={(e) => update(row.key, { qty: e.target.value })} className="h-10 w-12 shrink-0 rounded-lg bg-page px-1 text-center text-[15px]" />
                <input aria-label={`${t("review.unit")} ${i + 1}`} value={row.unit} onChange={(e) => update(row.key, { unit: e.target.value })} className="h-10 w-12 shrink-0 rounded-lg bg-page px-1 text-center text-[15px]" />
                <div className="flex min-w-0 flex-1 flex-col">
                  <input aria-label={`${t("review.item")} ${i + 1}`} value={row.item} onChange={(e) => update(row.key, { item: e.target.value })} className="h-7 w-full min-w-0 bg-transparent text-[15px]" />
                  <input aria-label={`${t("review.note")} ${i + 1}`} value={row.note} onChange={(e) => update(row.key, { note: e.target.value })} placeholder={t("review.note")} className="h-5 w-full min-w-0 bg-transparent text-xs text-muted placeholder:text-line" />
                </div>
                <button type="button" onClick={() => remove(row.key)} aria-label={`${t("review.removeLine")} ${i + 1}`} className="flex h-9 w-9 shrink-0 items-center justify-center text-muted">
                  <X size={18} aria-hidden />
                </button>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => setRows((rs) => [...rs, { key: nextKey++, mode: "text", raw: "", qty: "", unit: "", item: "", note: "" }])}
              className="flex w-full items-center gap-2 px-3 py-3 text-sm font-medium text-primary"
            >
              <Plus size={16} aria-hidden />
              {t("review.addLine")}
            </button>
          </li>
        </ul>
        {errors.lines ? <p role="alert" className="text-xs text-danger">{t(errors.lines)}</p> : null}
      </section>

      <Button type="submit" disabled={pending} className="h-[52px] text-base">
        {recipeId ? t("common.save") : t("review.save")}
      </Button>
    </form>
  );
}
