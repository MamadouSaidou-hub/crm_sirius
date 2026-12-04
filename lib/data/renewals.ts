/**
 * Renewals a commercial needs to see on their dashboard: the IARD policies
 * they sold whose expiry falls within the renewal window. RLS already scopes
 * the query to the user's own rows.
 */

import { createClient } from "@/lib/supabase/client";
import { RENEWAL_WINDOW_DAYS } from "@/lib/data/clients";
import { addDaysIso, todayIso } from "@/lib/portfolio";
import {
  POLICY_COLS,
  mapPolicyRow,
  type PayrollPolicy,
  type PolicyRow,
} from "@/lib/data/payroll";

export async function fetchMyExpiringPolicies(
  commercialId: string,
): Promise<PayrollPolicy[]> {
  const today = todayIso();
  const windowEnd = addDaysIso(today, RENEWAL_WINDOW_DAYS);
  const { data, error } = await createClient()
    .from("payroll_policies")
    .select(POLICY_COLS)
    .eq("commercial_id", commercialId)
    .gte("expiry_date", today)
    .lte("expiry_date", windowEnd)
    .order("expiry_date", { ascending: true });
  if (error) throw error;
  return ((data ?? []) as PolicyRow[]).map(mapPolicyRow);
}
