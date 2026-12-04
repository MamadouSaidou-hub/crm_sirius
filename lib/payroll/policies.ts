/**
 * Per-policy commission (IARD: auto, travel, health…).
 *
 * Unlike life products (a commission on every monthly payment, for the first
 * N months), a policy is commissioned ONCE, in the month of its effective date:
 *
 *   cabinet commission = base x rate + accessories x accessory share
 *   commercial's share = cabinet commission x retrocession
 *
 * The rate, the accessory share and the retrocession are the ones in force
 * when the policy takes effect (agreements and plans are effective-dated), so a
 * later renegotiation never changes a policy already issued.
 *
 * Pure and DB-free.
 */

import {
  MissingAgreementError,
  findAgreement,
  resolvePlan,
  type CommissionAgreement,
  type CommissionBase,
  type ContractScope,
  type RemunerationPlanEntry,
} from "@/lib/payroll/rates";

export interface PolicyInput {
  id: string;
  /** The commercial who brought the business; null = the cabinet's own client. */
  commercialId: string | null;
  produitId: string;
  /** 'YYYY-MM-DD'. Decides the payroll month and the rates applied. */
  dateEffet: string;
  primeNette: number;
  fga: number;
  taxes: number;
  accessoires: number;
  primeTtc: number;
}

/** A policy priced with the rates in force at its effective date. */
export interface PolicyEvaluated {
  policyId: string;
  /** null = the cabinet's own business: no retrocession. */
  commercialId: string | null;
  /** Payroll month ('YYYY-MM') = month of the effective date. */
  periode: string;
  base: CommissionBase;
  /** Amount the rate applies to, according to the agreement's base. */
  assiette: number;
  tauxCabinet: number;
  partAccessoires: number;
  accessoires: number;
  /**
   * What the policy counts for the monthly objective: the prime TTC (what the
   * client pays), or the prime nette when no TTC was recorded.
   */
  production: number;
  /** What the cabinet earns on this policy. */
  commissionCabinet: number;
  retrocession: number;
  /** What the commercial earns on this policy. */
  commissionCommercial: number;
}

/** Prime nette = TTC minus FGA, taxes and accessories (never negative). */
export function primeNetteFromTtc(
  primeTtc: number,
  fga: number,
  taxes: number,
  accessoires: number,
): number {
  return Math.max(0, primeTtc - fga - taxes - accessoires);
}

/**
 * Small gaps are treated as rounding noise from the source file: they do not
 * change the commission (the rate applies to the nette) and would clutter the
 * UI. Only a gap above the tolerance is considered worth reporting.
 */
export const TTC_GAP_TOLERANCE = 50;

/**
 * Difference between the prime TTC and the sum of its components (nette, FGA,
 * taxes, accessories). 0 = consistent, within `TTC_GAP_TOLERANCE`, or no TTC
 * recorded to compare with. Positive = the components fall short of the TTC.
 */
export function ttcGap(
  policy: Pick<PolicyInput, "primeNette" | "fga" | "taxes" | "accessoires" | "primeTtc">,
): number {
  if (policy.primeTtc <= 0) return 0;
  const components = policy.primeNette + policy.fga + policy.taxes + policy.accessoires;
  const gap = Math.round((policy.primeTtc - components) * 100) / 100;
  if (Math.abs(gap) <= TTC_GAP_TOLERANCE) return 0;
  return gap;
}

/** The amount the agreement's rate applies to. */
export function assietteDe(policy: PolicyInput, base: CommissionBase): number {
  switch (base) {
    case "prime_nette":
      return policy.primeNette;
    case "ttc":
      return policy.primeTtc;
    case "ht":
      return Math.max(0, policy.primeTtc - policy.taxes);
  }
}

/** Month ('YYYY-MM') of a 'YYYY-MM-DD' date. */
export function periodeDe(date: string): string {
  return date.slice(0, 7);
}

/**
 * Prices one policy. Throws `MissingAgreementError` / `MissingPlanError` when no
 * agreement or plan was in force at the effective date (never a silent 0).
 */
export function evaluatePolicy(
  policy: PolicyInput,
  scope: ContractScope,
  agreements: CommissionAgreement[],
  plans: RemunerationPlanEntry[],
): PolicyEvaluated {
  const periode = periodeDe(policy.dateEffet);
  const agreement = findAgreement(agreements, scope, periode);
  if (!agreement) throw new MissingAgreementError(scope, periode);

  const assiette = assietteDe(policy, agreement.base);
  const commissionCabinet =
    assiette * agreement.rate + policy.accessoires * agreement.accessoryShare;
  // The cabinet's own business pays no commercial, so no plan is needed either.
  const retrocession =
    policy.commercialId === null
      ? 0
      : (agreement.retrocessionRate ?? resolvePlan(plans, periode).tauxRetrocession);

  return {
    policyId: policy.id,
    commercialId: policy.commercialId,
    periode,
    base: agreement.base,
    assiette,
    tauxCabinet: agreement.rate,
    partAccessoires: agreement.accessoryShare,
    accessoires: policy.accessoires,
    production: policy.primeTtc > 0 ? policy.primeTtc : policy.primeNette,
    commissionCabinet,
    retrocession,
    commissionCommercial: commissionCabinet * retrocession,
  };
}
