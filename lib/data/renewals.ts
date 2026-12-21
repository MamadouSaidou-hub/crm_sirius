/**
 * Renewals a commercial needs to see on their dashboard + the full relance
 * pipeline for the gestionnaire/admin on /renewals. RLS scopes everything.
 *
 * The renewal cycle lives on `payroll_policies` itself (one in-flight cycle
 * at a time per policy): `renewal_status`, `renewal_note`,
 * `renewal_followup_date`. See `supabase/17_renewal_pipeline.sql`.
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

/** In-flight states; null = policy hasn't entered the pipeline yet. */
export type RenewalStatus =
  | "a_relancer"
  | "contacte"
  | "renouvele"
  | "perdu"
  | "sans_reponse";

export const RENEWAL_STATUS_LABELS: Record<RenewalStatus, string> = {
  a_relancer: "À relancer",
  contacte: "Contacté",
  renouvele: "Renouvelée",
  perdu: "Perdue",
  sans_reponse: "Sans réponse",
};

/** Statuses that keep the policy visible on the active pipeline. */
export const ACTIVE_RENEWAL_STATUSES: RenewalStatus[] = [
  "a_relancer",
  "contacte",
  "sans_reponse",
];

export interface RenewalRow extends PayrollPolicy {
  renewalStatus: RenewalStatus | null;
  renewalNote: string | null;
  renewalFollowupDate: string | null;
  renewalUpdatedAt: string | null;
  renewalUpdatedBy: string | null;
  /** Commercial who originally sold the policy (for grouping/display). */
  commercialName: string | null;
}

const RENEWAL_COLS = `${POLICY_COLS},renewal_status,renewal_note,renewal_followup_date,renewal_updated_at,renewal_updated_by,commercial:profiles!commercial_id(name)`;

interface RenewalRowRaw extends PolicyRow {
  renewal_status: RenewalStatus | null;
  renewal_note: string | null;
  renewal_followup_date: string | null;
  renewal_updated_at: string | null;
  renewal_updated_by: string | null;
  commercial: { name: string } | { name: string }[] | null;
}

function firstOf<T>(v: T | T[] | null): T | null {
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

function mapRenewalRow(r: RenewalRowRaw): RenewalRow {
  return {
    ...mapPolicyRow(r),
    renewalStatus: r.renewal_status,
    renewalNote: r.renewal_note,
    renewalFollowupDate: r.renewal_followup_date,
    renewalUpdatedAt: r.renewal_updated_at,
    renewalUpdatedBy: r.renewal_updated_by,
    commercialName: firstOf(r.commercial)?.name ?? null,
  };
}

/**
 * Compact dashboard view for a single commercial: next 30 days of renewals.
 * Keeps its original name so existing callers don't change.
 */
export async function fetchMyExpiringPolicies(
  commercialId: string,
): Promise<RenewalRow[]> {
  const today = todayIso();
  const windowEnd = addDaysIso(today, RENEWAL_WINDOW_DAYS);
  const { data, error } = await createClient()
    .from("payroll_policies")
    .select(RENEWAL_COLS)
    .eq("commercial_id", commercialId)
    .gte("expiry_date", today)
    .lte("expiry_date", windowEnd)
    .order("expiry_date", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((r) => mapRenewalRow(r as unknown as RenewalRowRaw));
}

export type RenewalWindow = 7 | 30 | 60;

export interface RenewalFilter {
  windowDays: RenewalWindow;
  /** null = the current user's whole scope; a specific commercial otherwise. */
  commercialId: string | null;
  /** Include renewed / lost cycles already closed this period. */
  includeClosed: boolean;
}

/**
 * Pipeline view for the gestionnaire/admin/manager on /renewals.
 * Returns every policy that has or needs a cycle inside the chosen window,
 * including those already closed this period when `includeClosed` is true.
 */
export async function fetchRenewalPipeline(
  filter: RenewalFilter,
): Promise<RenewalRow[]> {
  const today = todayIso();
  const windowEnd = addDaysIso(today, filter.windowDays);

  let query = createClient()
    .from("payroll_policies")
    .select(RENEWAL_COLS)
    .not("expiry_date", "is", null)
    .lte("expiry_date", windowEnd)
    // Closed cycles stay visible for a bit; everything else needs today or later.
    .or(`expiry_date.gte.${today},renewal_status.in.(renouvele,perdu)`)
    .order("expiry_date", { ascending: true });

  if (filter.commercialId) {
    query = query.eq("commercial_id", filter.commercialId);
  }
  if (!filter.includeClosed) {
    query = query.or("renewal_status.is.null,renewal_status.in.(a_relancer,contacte,sans_reponse)");
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((r) => mapRenewalRow(r as unknown as RenewalRowRaw));
}

/**
 * Count of policies in the "needs follow-up" bucket within the user's RLS
 * scope: null status (just entered the window) OR a_relancer. Used by the
 * sidebar badge so the gestionnaire sees the operational pressure at a glance.
 */
export async function fetchPendingRenewalCount(): Promise<number> {
  const today = todayIso();
  const windowEnd = addDaysIso(today, RENEWAL_WINDOW_DAYS);
  const { count, error } = await createClient()
    .from("payroll_policies")
    .select("id", { count: "exact", head: true })
    .not("expiry_date", "is", null)
    .gte("expiry_date", today)
    .lte("expiry_date", windowEnd)
    .or("renewal_status.is.null,renewal_status.eq.a_relancer");
  if (error) throw error;
  return count ?? 0;
}

export interface RenewalPatch {
  status: RenewalStatus | null;
  note?: string | null;
  followupDate?: string | null;
}

/** Update the renewal cycle of one policy. RLS enforces who may write. */
export async function updateRenewal(
  policyId: string,
  patch: RenewalPatch,
): Promise<void> {
  const payload: Record<string, unknown> = {
    renewal_status: patch.status,
  };
  if (patch.note !== undefined) payload.renewal_note = patch.note;
  if (patch.followupDate !== undefined) {
    payload.renewal_followup_date = patch.followupDate;
  }

  const { error } = await createClient()
    .from("payroll_policies")
    .update(payload)
    .eq("id", policyId);
  if (error) throw error;
}
