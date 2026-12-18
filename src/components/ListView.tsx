"use client";

import Link from "next/link";
import { useOptimistic, useRef, useState, useTransition } from "react";
import { Archive, Check, ChevronDown, History, MoreHorizontal, Plus, RefreshCw, Trash2 } from "lucide-react";
import {
  addManualItemAction, addStapleAction, deleteItemAction, removeStapleAction, restoreStapleItemAction, setAisleAction, toggleItemAction,
} from "@/app/actions/lists";
import { GenerateListButton } from "./GenerateListButton";
import { Sheet } from "./Sheet";
import { AISLE_LABEL_KEY, AISLE_ORDER, type Aisle } from "@/domain/aisles";
import type { GroceryList, ListItem } from "@/server/lists";
import { t } from "@/i18n/da";

function amount(item: ListItem): string {
  const base = item.displayQty ? `${item.displayQty} ${item.unit ?? ""}`.trim() : "";
  return item.toTaste ? `${base} ${t("list.toTaste")}`.trim() : base;
}

export function ListView({ list, subtitle, regenerateStart }: { list: GroceryList; subtitle: string; regenerateStart: string | null }) {
  const [checked, toggleOptimistic] = useOptimistic(
    new Set(list.items.filter((i) => i.checked).map((i) => i.id)),
    (state: Set<string>, id: string) => {
      const next = new Set(state);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    },
  );
  const [, startTransition] = useTransition();
  const [openId, setOpenId] = useState<string | null>(null);
  const [staplesOpen, setStaplesOpen] = useState(false);

  const regular = list.items.filter((i) => !i.isStaple);
  const stapleItems = list.items.filter((i) => i.isStaple);
  const done = regular.filter((i) => checked.has(i.id)).length;
  const open = list.items.find((i) => i.id === openId) ?? null;

  const toggle = (id: string) =>
    startTransition(async () => {
      toggleOptimistic(id);
      await toggleItemAction(id);
    });

  return (
    <main>
      <header className="flex flex-col gap-3 px-5 pb-3 pt-6">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[28px] font-bold leading-tight">{t("list.title")}</h1>
            <p className="truncate text-[13px] text-muted">{subtitle}</p>
          </div>
          <div className="flex w-20 shrink-0 flex-col items-end gap-1.5">
            <span data-testid="list-progress" className="tnum text-xs font-medium text-primary">
              {t("list.progress", { done, total: regular.length })}
            </span>
            <span className="h-1.5 w-full overflow-hidden rounded-full bg-line" aria-hidden>
              <span className="block h-full bg-primary" style={{ width: `${regular.length ? (done / regular.length) * 100 : 0}%` }} />
            </span>
          </div>
        </div>
        {list.stale && regenerateStart ? (
          <div role="status" className="flex items-center gap-3 rounded-2xl bg-accent-soft p-3">
            <RefreshCw size={18} className="shrink-0 text-accent-ink" aria-hidden />
            <p className="min-w-0 flex-1 text-[13px] text-accent-ink">{t("list.stale")}</p>
            <GenerateListButton start={regenerateStart} label={t("list.update")} variant="accent" compact />
          </div>
        ) : null}
        <AddItem listId={list.id} />
      </header>

      <div className="flex flex-col gap-4 px-5">
        {AISLE_ORDER.map((aisle) => {
          const items = regular.filter((i) => i.aisle === aisle);
          if (!items.length) return null;
          return (
            <section key={aisle} aria-labelledby={`aisle-${aisle}`}>
              <h2 id={`aisle-${aisle}`} className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
                {t(AISLE_LABEL_KEY[aisle])}
              </h2>
              <ul className="overflow-hidden rounded-2xl border border-line bg-surface">
                {items.map((item) => {
                  const isChecked = checked.has(item.id);
                  const hint = item.source === "unparsed" ? t("list.unparsedHint") : item.source === "manual" ? t("list.manualHint") : null;
                  return (
                    <li key={item.id} data-testid="list-item" data-checked={isChecked || undefined} className="flex items-center border-b border-line last:border-b-0">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isChecked}
                        aria-label={t("list.check", { name: item.displayName })}
                        onClick={() => toggle(item.id)}
                        className="flex min-h-12 min-w-0 flex-1 items-center gap-3 py-2 pl-3.5 text-left"
                      >
                        <span className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-md border-2 ${isChecked ? "border-primary bg-primary" : "border-line"}`}>
                          {isChecked ? <Check size={14} className="text-white" strokeWidth={3} aria-hidden /> : null}
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className={`break-words text-[15px] ${isChecked ? "text-muted line-through" : ""}`}>{item.displayName}</span>
                          {hint ? <span className="text-[11px] text-muted">{hint}</span> : null}
                        </span>
                        <span className={`tnum shrink-0 text-right text-[13px] ${isChecked ? "text-muted" : ""}`}>{amount(item)}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setOpenId(item.id)}
                        aria-label={`${item.displayName}: ${t("list.aisle")}`}
                        className="flex h-12 w-11 shrink-0 items-center justify-center text-muted"
                      >
                        <MoreHorizontal size={18} aria-hidden />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}

        {stapleItems.length ? (
          <section className="rounded-2xl border border-line bg-surface">
            <button
              type="button"
              aria-expanded={staplesOpen}
              onClick={() => setStaplesOpen((o) => !o)}
              className="flex w-full items-center gap-3 p-3.5 text-left"
            >
              <Archive size={18} className="shrink-0 text-muted" aria-hidden />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[15px] font-medium">{t("list.staples", { n: stapleItems.length })}</span>
                <span className="truncate text-xs text-muted">{stapleItems.map((i) => i.displayName).join(", ")}</span>
              </span>
              <ChevronDown size={18} className={`shrink-0 text-muted transition ${staplesOpen ? "rotate-180" : ""}`} aria-hidden />
            </button>
            {staplesOpen ? (
              <ul className="border-t border-line">
                {stapleItems.map((item) => (
                  <li key={item.id} data-testid="staple-item" className="flex items-center gap-2 border-b border-line px-3.5 py-2 last:border-b-0">
                    <span className="min-w-0 flex-1 truncate text-[15px]">{item.displayName}</span>
                    <span className="tnum shrink-0 text-[13px] text-muted">{amount(item)}</span>
                    <button
                      type="button"
                      onClick={() => startTransition(() => restoreStapleItemAction(item.id))}
                      className="min-h-9 shrink-0 rounded-full bg-primary-soft px-3 text-xs font-semibold text-primary"
                    >
                      {t("list.addBackToList")}
                    </button>
                    <button type="button" onClick={() => setOpenId(item.id)} aria-label={`${item.displayName}: ${t("list.aisle")}`} className="flex h-9 w-8 shrink-0 items-center justify-center text-muted">
                      <MoreHorizontal size={18} aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ) : null}

        <Link href="/lists" className="flex items-center justify-center gap-2 py-2 text-sm font-medium text-primary">
          <History size={16} aria-hidden />{t("list.past")}
        </Link>
      </div>

      {open ? <ItemSheet key={open.id} item={open} onClose={() => setOpenId(null)} /> : null}
    </main>
  );
}

function AddItem({ listId }: { listId: string }) {
  const [pending, startTransition] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={form}
      onSubmit={(e) => {
        e.preventDefault();
        const input = e.currentTarget.elements.namedItem("item") as HTMLInputElement;
        const text = input.value;
        if (!text.trim()) return;
        startTransition(async () => {
          const res = await addManualItemAction(listId, text);
          if (res.ok) input.value = "";
        });
      }}
      className="flex items-center gap-2 rounded-2xl border border-line bg-surface pl-3.5 pr-1.5"
    >
      <Plus size={18} className="shrink-0 text-primary" aria-hidden />
      <label htmlFor="add-item" className="sr-only">{t("list.add")}</label>
      <input id="add-item" name="item" autoComplete="off" placeholder={t("list.addPlaceholder")} className="h-12 min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
      <button type="submit" disabled={pending} className="min-h-9 shrink-0 rounded-full px-3 text-sm font-semibold text-primary disabled:opacity-50">
        {t("list.add")}
      </button>
    </form>
  );
}

function ItemSheet({ item, onClose }: { item: ListItem; onClose: () => void }) {
  const [pending, startTransition] = useTransition();
  const [aisle, setAisle] = useState<Aisle>(item.aisle);
  const title = [item.displayName, amount(item)].filter(Boolean).join(" · ");
  const canAisle = item.source !== "unparsed" && item.itemKey;

  const run = (fn: () => Promise<void>, close = true) =>
    startTransition(async () => {
      await fn();
      if (close) onClose();
    });

  return (
    <Sheet open onClose={onClose} label={item.displayName}>
      <div className="flex flex-col gap-4">
        <div>
          <h2 className="break-words text-lg font-bold">{title}</h2>
          {item.sources.length ? (
            <p className="text-[13px] text-muted">{t("list.from", { sources: item.sources.join(", ") })}</p>
          ) : item.source === "manual" ? (
            <p className="text-[13px] text-muted">{t("list.manualHint")}</p>
          ) : null}
        </div>

        {canAisle ? (
          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">{t("list.aisle")}</h3>
            <div role="radiogroup" aria-label={t("list.aisle")} className="flex flex-wrap gap-1.5">
              {AISLE_ORDER.map((a) => (
                <button
                  key={a}
                  type="button"
                  role="radio"
                  aria-checked={a === aisle}
                  disabled={pending}
                  onClick={() => {
                    setAisle(a);
                    run(() => setAisleAction(item.itemKey!, a), false);
                  }}
                  className={`min-h-9 rounded-full px-3.5 text-[13px] font-medium ${a === aisle ? "bg-primary text-white" : "border border-line bg-surface"}`}
                >
                  {t(AISLE_LABEL_KEY[a])}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted">{t("list.aisleRemembered")}</p>
          </div>
        ) : null}

        <div className="flex flex-col border-t border-line pt-2">
          {canAisle ? (
            item.isStaple ? (
              <button type="button" disabled={pending} onClick={() => run(() => removeStapleAction(item.itemKey!))} className="flex min-h-12 items-center gap-3 text-left">
                <Archive size={18} className="text-muted" aria-hidden />
                <span className="text-[15px] font-medium">{t("list.removeStaple")}</span>
              </button>
            ) : (
              <button type="button" disabled={pending} onClick={() => run(() => addStapleAction(item.itemKey!, item.displayName))} className="flex min-h-12 items-center gap-3 text-left">
                <Archive size={18} className="text-muted" aria-hidden />
                <span className="flex flex-col">
                  <span className="text-[15px] font-medium">{t("list.markStaple")}</span>
                  <span className="text-xs text-muted">{t("list.markStapleHint")}</span>
                </span>
              </button>
            )
          ) : null}
          <button type="button" disabled={pending} onClick={() => run(() => deleteItemAction(item.id))} className="flex min-h-12 items-center gap-3 text-left text-danger">
            <Trash2 size={18} aria-hidden />
            <span className="text-[15px] font-medium">{t("list.deleteItem")}</span>
          </button>
        </div>
      </div>
    </Sheet>
  );
}
