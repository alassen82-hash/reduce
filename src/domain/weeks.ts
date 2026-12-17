// Calendar helpers on ISO date strings (YYYY-MM-DD), computed in UTC so they
// never shift with time zones or DST (AC-21, AC-45).

import { t, type I18nKey } from "@/i18n/da";

const DAY_MS = 86_400_000;

function toUtc(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function fromUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return fromUtc(toUtc(value)) === value;
}

/** Today's date on the PC (local time), as YYYY-MM-DD. */
export function today(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(date: string, days: number): string {
  return fromUtc(toUtc(date) + days * DAY_MS);
}

/** 1 = Monday … 7 = Sunday */
export function isoWeekday(date: string): number {
  const js = new Date(toUtc(date)).getUTCDay(); // 0 = Sunday
  return js === 0 ? 7 : js;
}

/** First date of the week containing `date`, for a household week starting on `firstDay` (1–7). */
export function weekStart(date: string, firstDay: number): string {
  const diff = (isoWeekday(date) - firstDay + 7) % 7;
  return addDays(date, -diff);
}

export function weekDates(start: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** ISO week number of the week's middle day (start + 3). */
export function weekNumber(start: string): number {
  const mid = addDays(start, 3);
  const thursday = addDays(mid, 4 - isoWeekday(mid));
  const yearStart = Date.UTC(Number(thursday.slice(0, 4)), 0, 1);
  return Math.floor((toUtc(thursday) - yearStart) / DAY_MS / 7) + 1;
}

function day(date: string) {
  return Number(date.slice(8, 10));
}
function monthName(date: string) {
  return t(`month.${Number(date.slice(5, 7))}` as I18nKey);
}

/** "14. – 20. december" or "28. december – 3. januar" */
export function formatWeekRange(start: string): string {
  const end = addDays(start, 6);
  if (start.slice(5, 7) === end.slice(5, 7)) {
    return `${day(start)}. – ${day(end)}. ${monthName(end)}`;
  }
  return `${day(start)}. ${monthName(start)} – ${day(end)}. ${monthName(end)}`;
}

/** "Onsdag 16. december" */
export function formatLongDate(date: string): string {
  return `${t(`weekday.${isoWeekday(date)}` as I18nKey)} ${day(date)}. ${monthName(date)}`;
}

export function shortWeekday(date: string): string {
  return t(`weekdayShort.${isoWeekday(date)}` as I18nKey);
}
