import { createClient } from "@/lib/supabase/client";
import type { User } from "@/lib/types";
import { addDaysIso, todayIso } from "@/lib/portfolio";
import { RENEWAL_WINDOW_DAYS } from "@/lib/data/clients";
import { fetchAssignableCommercials } from "@/lib/data/profiles";
import { fetchInsurers } from "@/lib/data/insurers";
import {
  POLICY_COLS,
  fetchPayrollProducts,
  mapPolicyRow,
  type PayrollPolicy,
  type PayrollProduct,
  type PolicyRow,
} from "@/lib/data/payroll";
import {
  fetchCommissionAgreements,
  fetchRemunerationPlans,
} from "@/lib/data/commissions";
import { evaluatePolicy } from "@/lib/payroll/policies";
import type {
  CommissionAgreement,
  RemunerationPlanEntry,
} from "@/lib/payroll/rates";

/** A policy ready to display in the global overview. */
export interface PortfolioPolicy extends PayrollPolicy {
  productLabel: string;
  insurerName: string;
  /** The commercial's name, or null for the cabinet's own business. */
  commercialName: string | null;
  /** null when no commission agreement covers the product at that date. */
  commissionCabinet: number | null;
}

export interface PortfolioSnapshot {
  clients: number;
  /** Policies whose end date has not passed. */
  inForce: number;
  expiringCount: number;
  expiring: PortfolioPolicy[];
  recent: PortfolioPolicy[];
  /** The cabinet's own business taking effect this month. */
  ownMonth: { count: number; primeNette: number; commission: number };
}

/** Prices and labels policies for display; a policy without a rate shows no commission. */
export function decoratePolicies(
  policies: PayrollPolicy[],
  products: PayrollProduct[],
  insurerNames: Map<string, string>,
  commercialNames: Map<string, string>,
  agreements: CommissionAgreement[],
  plans: RemunerationPlanEntry[],
): PortfolioPolicy[] {
  const productById = new Map(products.map((p) => [p.id, p]));
  return policies.map((policy) => {
    const product = productById.get(policy.produitId);
    let commissionCabinet: number | null = null;
    if (product) {
      try {
        commissionCabinet = evaluatePolicy(
          policy,
          {
            insurerId: product.insurerId,
            productId: product.id,
            productType: product.productType,
          },
          agreements,
          plans,
        ).commissionCabinet;
      } catch {
        commissionCabinet = null;
      }
    }
    return {
      ...policy,
      productLabel: product?.label ?? "Produit",
      insurerName: product ? (insurerNames.get(product.insurerId) ?? "") : "",
      commercialName: policy.commercialId
        ? (commercialNames.get(policy.commercialId) ?? "Commercial")
        : null,
      commissionCabinet,
    };
  });
}

/** Everything the dashboard's portfolio section shows, in one load. */
export async function fetchPortfolio(user: User): Promise<PortfolioSnapshot> {
  const sb = createClient();
  const today = todayIso();
  const windowEnd = addDaysIso(today, RENEWAL_WINDOW_DAYS);
  const monthStart = `${today.slice(0, 7)}-01`;

  const [
    clientsResult,
    inForceResult,
    expiringResult,
    recentResult,
    monthResult,
    products,
    insurers,
    commercials,
    agreements,
    plans,
  ] = await Promise.all([
    sb.from("clients").select("id", { count: "exact", head: true }),
    sb
      .from("payroll_policies")
      .select("id", { count: "exact", head: true })
      .gte("expiry_date", today),
    sb
      .from("payroll_policies")
      .select(POLICY_COLS, { count: "exact" })
      .gte("expiry_date", today)
      .lte("expiry_date", windowEnd)
      .order("expiry_date", { ascending: true })
      .limit(10),
    sb
      .from("payroll_policies")
      .select(POLICY_COLS)
      .order("effective_date", { ascending: false })
      .limit(10),
    sb
      .from("payroll_policies")
      .select(POLICY_COLS)
      .is("commercial_id", null)
      .gte("effective_date", monthStart)
      .lte("effective_date", today),
    fetchPayrollProducts(),
    fetchInsurers(),
    fetchAssignableCommercials(user),
    fetchCommissionAgreements(),
    fetchRemunerationPlans(),
  ]);

  for (const result of [clientsResult, inForceResult, expiringResult, recentResult, monthResult]) {
    if (result.error) throw result.error;
  }

  const insurerNames = new Map(insurers.map((i) => [i.id, i.shortName]));
  const commercialNames = new Map(commercials.map((c) => [c.id, c.name]));
  const decorate = (rows: unknown) =>
    decoratePolicies(
      ((rows ?? []) as PolicyRow[]).map(mapPolicyRow),
      products,
      insurerNames,
      commercialNames,
      agreements,
      plans,
    );

  const own = decorate(monthResult.data);
  return {
    clients: clientsResult.count ?? 0,
    inForce: inForceResult.count ?? 0,
    expiringCount: expiringResult.count ?? 0,
    expiring: decorate(expiringResult.data),
    recent: decorate(recentResult.data),
    ownMonth: {
      count: own.length,
      primeNette: own.reduce((sum, p) => sum + p.primeNette, 0),
      commission: own.reduce((sum, p) => sum + (p.commissionCabinet ?? 0), 0),
    },
  };
}
