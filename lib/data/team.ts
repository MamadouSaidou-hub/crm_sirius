import { createClient } from "@/lib/supabase/client";
import type { User } from "@/lib/types";
import { computePayrollLines, fetchPayrollRaw } from "@/lib/data/payroll";
import { targetOf, type Targets } from "@/lib/payroll/objectives";

/** One month of a commercial's results. */
export interface MonthResult {
  period: string;
  production: number;
  target: number;
  /** Total pay of the month (base fixe and commissions). */
  pay: number;
  /** False when the month could not be priced (a missing commission agreement). */
  priced: boolean;
}

/**
 * A commercial's production, objective and pay over `periods` (oldest first).
 * The data is loaded once and each month is computed from it.
 */
export async function fetchCommercialHistory(
  current: User,
  commercialId: string,
  periods: string[],
): Promise<MonthResult[]> {
  const [raw, objectivesResult] = await Promise.all([
    fetchPayrollRaw(current),
    createClient()
      .from("objectives")
      .select("period,target_amount")
      .eq("user_id", commercialId)
      .in("period", periods),
  ]);

  const byPeriod = new Map<string, Targets>();
  for (const row of (objectivesResult.data ?? []) as Array<{
    period: string;
    target_amount: number;
  }>) {
    byPeriod.set(row.period, { [commercialId]: Number(row.target_amount) });
  }

  return periods.map((period) => {
    const target = targetOf(byPeriod.get(period) ?? {}, commercialId);
    try {
      const line = computePayrollLines(raw, period).find(
        (l) => l.commercialId === commercialId,
      );
      return {
        period,
        production: line?.production ?? 0,
        target,
        pay: line?.total ?? 0,
        priced: true,
      };
    } catch {
      return { period, production: 0, target, pay: 0, priced: false };
    }
  });
}
