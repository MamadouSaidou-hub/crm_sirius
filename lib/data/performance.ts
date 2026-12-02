import { createClient } from "@/lib/supabase/client";
import type { Objective } from "@/lib/types";

/* --- Period helpers (pure) ------------------------------------------ */

const now = new Date();
function periodOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
export const CURRENT_PERIOD = periodOf(now);
function periodMinus(n: number): string {
  return periodOf(new Date(now.getFullYear(), now.getMonth() - n, 1));
}
export function recentPeriods(count = 6): string[] {
  return Array.from({ length: count }, (_, i) => periodMinus(i));
}
export function attainment(realized: number, target: number): number {
  if (target <= 0) return 0;
  return Math.round((realized / target) * 100);
}

/* --- Objectives ----------------------------------------------------- */

interface ObjectiveRow {
  id: string;
  user_id: string;
  period: string;
  target_amount: number;
  set_by: string | null;
  created_at: string;
}
const OBJ_COLS = "id,user_id,period,target_amount,set_by,created_at";

function mapObjective(r: ObjectiveRow): Objective {
  return {
    id: r.id,
    userId: r.user_id,
    period: r.period,
    targetAmount: Number(r.target_amount),
    setBy: r.set_by ?? "",
    createdAt: r.created_at,
  };
}

export async function fetchObjectives(period: string): Promise<Objective[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("objectives")
    .select(OBJ_COLS)
    .eq("period", period);
  if (error) throw error;
  return (data ?? []).map((r) => mapObjective(r as ObjectiveRow));
}

export async function fetchObjective(
  userId: string,
  period: string,
): Promise<Objective | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("objectives")
    .select(OBJ_COLS)
    .eq("user_id", userId)
    .eq("period", period)
    .maybeSingle();
  if (error) throw error;
  return data ? mapObjective(data as ObjectiveRow) : null;
}

/** Sets the objective of several commercials for one month in a single call. */
export async function upsertObjectives(
  entries: Array<{ userId: string; targetAmount: number }>,
  setBy: string,
  period: string,
): Promise<void> {
  if (entries.length === 0) return;
  const supabase = createClient();
  const { error } = await supabase.from("objectives").upsert(
    entries.map((e) => ({
      user_id: e.userId,
      period,
      target_amount: e.targetAmount,
      set_by: setBy,
    })),
    { onConflict: "user_id,period" },
  );
  if (error) throw error;
}

export async function upsertObjective(
  userId: string,
  targetAmount: number,
  setBy: string,
  period: string,
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from("objectives").upsert(
    { user_id: userId, period, target_amount: targetAmount, set_by: setBy },
    { onConflict: "user_id,period" },
  );
  if (error) throw error;
}
