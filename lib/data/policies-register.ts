import { createClient } from "@/lib/supabase/client";
import { escapeSearch } from "@/lib/clients";
import { addDaysIso, todayIso } from "@/lib/portfolio";
import {
  POLICY_COLS,
  mapPolicyRow,
  type PayrollPolicy,
  type PolicyRow,
} from "@/lib/data/payroll";

export const POLICIES_PAGE_SIZE = 25;

export type PolicyOrigin = "all" | "cabinet" | "commercial";
export type PolicyStatus = "all" | "active" | "expiring" | "expired";

export interface PoliciesQuery {
  query: string;
  page: number;
  /** An insurer id, or "all". */
  insurerId: string;
  origin: PolicyOrigin;
  status: PolicyStatus;
}

/**
 * One page of IARD policies (the cabinet's and the commercials'), filtered on
 * the server: search on the insured's name or registration number, insurer,
 * origin and running / expiring / expired status. Newest first.
 */
export async function fetchPoliciesPage(
  params: PoliciesQuery,
  renewalWindowDays: number,
): Promise<{ items: PayrollPolicy[]; total: number }> {
  const today = todayIso();
  const from = params.page * POLICIES_PAGE_SIZE;
  const insurerFilter = params.insurerId !== "all";

  let request = createClient()
    .from("payroll_policies")
    .select(
      insurerFilter
        ? `${POLICY_COLS},product:payroll_products!inner(insurer_id)`
        : POLICY_COLS,
      { count: "exact" },
    )
    .order("effective_date", { ascending: false })
    .range(from, from + POLICIES_PAGE_SIZE - 1);

  const text = params.query.trim();
  if (text) {
    const pattern = `%${escapeSearch(text)}%`;
    request = request.or(`client_name.ilike.${pattern},reference.ilike.${pattern}`);
  }
  if (insurerFilter) request = request.eq("product.insurer_id", params.insurerId);
  if (params.origin === "cabinet") request = request.is("commercial_id", null);
  if (params.origin === "commercial") request = request.not("commercial_id", "is", null);
  if (params.status === "active") request = request.gte("expiry_date", today);
  if (params.status === "expired") request = request.lt("expiry_date", today);
  if (params.status === "expiring") {
    request = request
      .gte("expiry_date", today)
      .lte("expiry_date", addDaysIso(today, renewalWindowDays));
  }

  const { data, error, count } = await request;
  if (error) throw error;
  const items = ((data ?? []) as unknown as PolicyRow[]).map(mapPolicyRow);
  return { items, total: count ?? items.length };
}
