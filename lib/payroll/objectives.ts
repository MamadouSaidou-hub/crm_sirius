/**
 * Monthly production objective of a commercial, and how they are pacing toward
 * it. The objective is 500 000 F for everyone unless a manager (or the
 * direction) set another amount for that commercial and that month. Pure.
 */

import { OBJECTIF_MENSUEL_COMMERCIAL } from "@/lib/payroll/config";

/** Objective amounts set for a month, by commercial id. */
export type Targets = Record<string, number>;

/** The objective of a commercial: the amount set for them, else the default. */
export function targetOf(targets: Targets, commercialId: string): number {
  const set = targets[commercialId];
  return set !== undefined && set > 0 ? set : OBJECTIF_MENSUEL_COMMERCIAL;
}

/** `count` months ending at `period` (inclusive), oldest first: ("2026-11", 3) -> Sep, Oct, Nov. */
export function periodsEndingAt(period: string, count: number): string[] {
  const [year, month] = period.split("-").map(Number);
  return Array.from({ length: count }, (_, i) => {
    const date = new Date(year, month - 1 - (count - 1 - i), 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  });
}

export function daysInMonthOf(period: string): number {
  const [year, month] = period.split("-").map(Number);
  return new Date(year, month, 0).getDate();
}

/**
 * How many days of `period` have gone by on `today`: the day number during that
 * month, every day once it is over, none if it has not started.
 */
export function elapsedDays(period: string, today: Date): number {
  const current = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  if (period < current) return daysInMonthOf(period);
  if (period > current) return 0;
  return today.getDate();
}

export type Pace = "reached" | "ahead" | "on_track" | "late";

/** Below this share of the expected production, a commercial is "late". */
const LATE_BELOW = 0.75;
/** At or above this share of the expected production, a commercial is "ahead". */
const AHEAD_FROM = 1.1;
/** Too early in the month to judge a pace. */
const MIN_DAYS_TO_JUDGE = 5;

/**
 * Compares what has been produced with what should have been by now, assuming
 * production is spread evenly over the month.
 */
export function paceOf(
  production: number,
  target: number,
  elapsed: number,
  daysInMonth: number,
): Pace {
  if (production >= target) return "reached";
  // The month is over and the objective was missed.
  if (elapsed >= daysInMonth) return "late";
  if (elapsed < MIN_DAYS_TO_JUDGE) return "on_track";

  const expected = target * (elapsed / daysInMonth);
  const ratio = production / expected;
  if (ratio >= AHEAD_FROM) return "ahead";
  return ratio >= LATE_BELOW ? "on_track" : "late";
}

export const PACE_LABELS: Record<Pace, string> = {
  reached: "Atteint",
  ahead: "En avance",
  on_track: "Dans le rythme",
  late: "En retard",
};
