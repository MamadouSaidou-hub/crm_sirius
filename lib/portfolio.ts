/**
 * Pure helpers for the portfolio views (clients, policies, renewals): date
 * arithmetic on 'YYYY-MM-DD' strings, coverage status and contact links. They
 * work in UTC on purpose, so a date never shifts with the viewer's time zone.
 */

/** 'YYYY-MM-DD' of today in the viewer's calendar. */
export function todayIso(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function parse(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function format(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDaysIso(iso: string, days: number): string {
  const date = parse(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return format(date);
}

/** Adds calendar months, keeping the day when possible (31 Jan + 1 month = 28/29 Feb). */
export function addMonthsIso(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return format(target);
}

/** Whole days from `today` to `iso` (negative once past). */
export function daysUntil(iso: string, today: string): number {
  return Math.round((parse(iso).getTime() - parse(today).getTime()) / 86_400_000);
}

export type Coverage = "none" | "active" | "expired";

/** Is the client covered, judging by the end date of their latest policy? */
export function coverageOf(lastExpiry: string | null, today: string): Coverage {
  if (!lastExpiry) return "none";
  return lastExpiry >= today ? "active" : "expired";
}

export type Urgency = "urgent" | "soon" | "normal";

/** How pressing a renewal is: a week or less is urgent, two weeks is soon. */
export function urgencyOf(days: number): Urgency {
  if (days <= 7) return "urgent";
  if (days <= 15) return "soon";
  return "normal";
}

/**
 * International digits of a Senegalese or foreign number, for wa.me and tel:
 * links. A 9-digit local number gets the 221 prefix. Null when unusable.
 */
function internationalDigits(phone: string | null | undefined): string | null {
  let digits = (phone ?? "").replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 9) return `221${digits}`;
  if (digits.length >= 10 && digits.length <= 15) return digits;
  return null;
}

export function whatsappUrl(phone: string | null | undefined): string | null {
  const digits = internationalDigits(phone);
  return digits ? `https://wa.me/${digits}` : null;
}

export function telUrl(phone: string | null | undefined): string | null {
  const digits = internationalDigits(phone);
  return digits ? `tel:+${digits}` : null;
}
