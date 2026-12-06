import { createClient } from "@/lib/supabase/client";
import type { ProductSegment, ProductType, User } from "@/lib/types";
import { fetchAssignableCommercials, fetchManagersInScope } from "@/lib/data/profiles";
import { SALAIRE_MENSUEL_MANAGER } from "@/lib/payroll/config";
import { fetchObjectives } from "@/lib/data/performance";
import type { Targets } from "@/lib/payroll/objectives";
import {
  fetchCommissionAgreements,
  fetchRemunerationPlans,
} from "@/lib/data/commissions";
import {
  calculerRemuneration,
  type ContratInput,
  type ProduitInput,
  type RemunerationResult,
  type VersementInput,
} from "@/lib/payroll/engine";
import {
  makeRatesResolver,
  type CommissionAgreement,
  type RemunerationPlan,
  type RemunerationPlanEntry,
} from "@/lib/payroll/rates";
import {
  evaluatePolicy,
  type PolicyEvaluated,
  type PolicyInput,
} from "@/lib/payroll/policies";
import {
  computeCommercialProfitability,
  computeProfitability,
  type CommercialProfitability,
  type ProfitabilityPoint,
} from "@/lib/payroll/profitability";

/* --- Types ----------------------------------------------------------- */

/**
 * How a product is commissioned:
 *  - per_payment: on every payment of a contract (life), for its first N months;
 *  - per_policy: once, when the policy takes effect (IARD).
 */
export type CommissionMode = "per_payment" | "per_policy";

export interface PayrollProduct extends ProduitInput {
  code: string;
  label: string;
  /** Product line, used to pick the cabinet commission agreement. */
  productType: ProductType;
  insurerId: string;
  segment: ProductSegment;
  commissionMode: CommissionMode;
  defaultSubscription: number;
  minPayment: number;
}

/** An IARD policy as stored (see `PolicyInput` for the pricing fields). */
export interface PayrollPolicy extends PolicyInput {
  /** The cabinet client this policy belongs to (null for older policies). */
  clientId: string | null;
  clientName: string;
  reference: string | null;
  dateExpiration: string | null;
}

export interface PayrollContract extends ContratInput {
  clientName: string;
  durationMonths: number;
  status: "actif" | "resilie";
  prospectId: string | null;
  insurerId: string;
}

export interface PayrollLine extends RemunerationResult {
  commercial: User;
}

export interface PayrollSnapshot {
  products: PayrollProduct[];
  contracts: PayrollContract[];
  payments: VersementInput[];
  lines: PayrollLine[];
  /** What the cabinet earns vs spends on these commercials, for the period. */
  profitability: ProfitabilityPoint;
  /** Objectives set for the period, by commercial (others use the default). */
  targets: Targets;
  /** IARD policies visible to the user (all months). */
  policies: PayrollPolicy[];
  /** Raw rate tables, so forms can preview a policy's commission. */
  agreements: CommissionAgreement[];
  plans: RemunerationPlanEntry[];
  /** Plan in force for the requested period. */
  plan: RemunerationPlan;
  /** Cabinet commission rate (0..1) by contract id, for the requested period. */
  cabinetRates: Record<string, number>;
}

export interface NewPayrollPolicy {
  /** null = the cabinet's own business (no commission for a commercial). */
  commercialId: string | null;
  clientId?: string | null;
  productId: string;
  clientName: string;
  reference: string | null;
  effectiveDate: string;
  expiryDate: string | null;
  primeNette: number;
  fga: number;
  taxes: number;
  accessories: number;
  primeTtc: number;
  createdBy: string;
}

export interface NewPayrollContract {
  commercialId: string;
  productId: string;
  insurerId: string;
  clientName: string;
  signatureDate: string;
  subscriptionAmount: number;
  referencePremium: number;
  durationMonths: number;
  prospectId?: string | null;
}

/* --- Row shapes ------------------------------------------------------ */

interface ProductRow {
  id: string;
  code: string;
  label: string;
  product_type: ProductType;
  insurer_id: string;
  segment: ProductSegment;
  commission_mode: CommissionMode;
  default_subscription: number;
  min_payment: number;
  assiette_type: ProduitInput["assietteType"];
  frequency: ProduitInput["frequenceCotisation"];
}

export interface PolicyRow {
  id: string;
  commercial_id: string | null;
  client_id: string | null;
  product_id: string;
  client_name: string;
  reference: string | null;
  effective_date: string;
  expiry_date: string | null;
  prime_nette: number;
  fga: number;
  taxes: number;
  accessories: number;
  prime_ttc: number;
}

interface ContractRow {
  id: string;
  commercial_id: string;
  product_id: string;
  insurer_id: string;
  prospect_id: string | null;
  client_name: string;
  signature_date: string;
  subscription_amount: number;
  reference_premium: number;
  duration_months: number;
  status: "actif" | "resilie";
}

interface PaymentRow {
  id: string;
  contract_id: string;
  period: string;
  amount: number;
  is_subscription: boolean;
}

/* --- Reads ----------------------------------------------------------- */

export async function fetchPayrollProducts(): Promise<PayrollProduct[]> {
  const { data, error } = await createClient()
    .from("payroll_products")
    .select(
      "id,code,label,product_type,insurer_id,segment,commission_mode,default_subscription,min_payment,assiette_type,frequency",
    )
    .order("label");
  if (error) throw error;
  return ((data ?? []) as ProductRow[]).map((r) => ({
    id: r.id,
    code: r.code,
    label: r.label,
    productType: r.product_type,
    insurerId: r.insurer_id,
    segment: r.segment,
    commissionMode: r.commission_mode,
    defaultSubscription: Number(r.default_subscription),
    minPayment: Number(r.min_payment),
    assietteType: r.assiette_type,
    frequenceCotisation: r.frequency,
  }));
}

export async function fetchPayrollContracts(): Promise<PayrollContract[]> {
  const { data, error } = await createClient()
    .from("payroll_contracts")
    .select(
      "id,commercial_id,product_id,insurer_id,prospect_id,client_name,signature_date,subscription_amount,reference_premium,duration_months,status",
    )
    .order("signature_date", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as ContractRow[]).map((r) => ({
    id: r.id,
    commercialId: r.commercial_id,
    produitId: r.product_id,
    insurerId: r.insurer_id,
    prospectId: r.prospect_id,
    clientName: r.client_name,
    dateSignature: r.signature_date,
    souscriptionMontant: Number(r.subscription_amount),
    cotisationReference: Number(r.reference_premium),
    durationMonths: r.duration_months,
    dureeContratMois: r.duration_months,
    status: r.status,
  }));
}

export async function fetchPayrollPayments(): Promise<VersementInput[]> {
  const { data, error } = await createClient()
    .from("payroll_payments")
    .select("id,contract_id,period,amount,is_subscription");
  if (error) throw error;
  return ((data ?? []) as PaymentRow[]).map((r) => ({
    id: r.id,
    contratId: r.contract_id,
    periode: r.period,
    montant: Number(r.amount),
    estSouscription: r.is_subscription,
  }));
}

export const POLICY_COLS =
  "id,commercial_id,client_id,product_id,client_name,reference,effective_date,expiry_date,prime_nette,fga,taxes,accessories,prime_ttc";

export function mapPolicyRow(r: PolicyRow): PayrollPolicy {
  return {
    id: r.id,
    commercialId: r.commercial_id,
    clientId: r.client_id,
    produitId: r.product_id,
    clientName: r.client_name,
    reference: r.reference,
    dateEffet: r.effective_date,
    dateExpiration: r.expiry_date,
    primeNette: Number(r.prime_nette),
    fga: Number(r.fga),
    taxes: Number(r.taxes),
    accessoires: Number(r.accessories),
    primeTtc: Number(r.prime_ttc),
  };
}

/**
 * Policies that belong to a commercial (the payroll). The cabinet's own
 * policies live in the Clients area and stay out of the payroll screens.
 */
export async function fetchPayrollPolicies(): Promise<PayrollPolicy[]> {
  const { data, error } = await createClient()
    .from("payroll_policies")
    .select(POLICY_COLS)
    .not("commercial_id", "is", null)
    .order("effective_date", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as PolicyRow[]).map(mapPolicyRow);
}

export interface PayrollRaw {
  products: PayrollProduct[];
  contracts: PayrollContract[];
  payments: VersementInput[];
  policies: PayrollPolicy[];
  commercials: User[];
  /** Managers whose salary is a cabinet expense within the current view. */
  managers: User[];
  agreements: CommissionAgreement[];
  plans: RemunerationPlanEntry[];
}

/** Loads every row the current user may see (RLS scopes them) — once. */
export async function fetchPayrollRaw(current: User): Promise<PayrollRaw> {
  const [products, contracts, payments, policies, commercials, managers, agreements, plans] =
    await Promise.all([
      fetchPayrollProducts(),
      fetchPayrollContracts(),
      fetchPayrollPayments(),
      fetchPayrollPolicies(),
      fetchAssignableCommercials(current),
      fetchManagersInScope(current),
      fetchCommissionAgreements(),
      fetchRemunerationPlans(),
    ]);
  return {
    products,
    contracts,
    payments,
    policies,
    commercials,
    managers,
    agreements,
    plans,
  };
}

/**
 * Prices every IARD policy with the rates in force at its effective date.
 * Throws a Missing*Error when a policy has no agreement/plan (never a silent 0).
 */
export function evaluatePolicies(raw: PayrollRaw): PolicyEvaluated[] {
  const productById = new Map(raw.products.map((p) => [p.id, p]));
  return raw.policies.map((policy) => {
    const product = productById.get(policy.produitId);
    if (!product) {
      throw new Error(`Produit introuvable pour la police ${policy.id}.`);
    }
    return evaluatePolicy(
      policy,
      {
        insurerId: product.insurerId,
        productId: product.id,
        productType: product.productType,
      },
      raw.agreements,
      raw.plans,
    );
  });
}

/** Builds the per-period plan / cabinet-rate resolver from the loaded rows. */
export function ratesResolverFor(raw: PayrollRaw) {
  const productById = new Map(raw.products.map((p) => [p.id, p]));
  const contractById = new Map(raw.contracts.map((c) => [c.id, c]));

  return makeRatesResolver(
    raw.agreements,
    raw.plans,
    (contratId) => {
      const contract = contractById.get(contratId);
      const product = contract && productById.get(contract.produitId);
      if (!contract || !product) {
        throw new Error(`Contrat ou produit introuvable (${contratId}).`);
      }
      return {
        insurerId: contract.insurerId,
        productId: product.id,
        productType: product.productType,
      };
    },
    // The remuneration plan is frozen at the contract's signature date.
    (contratId) => {
      const contract = contractById.get(contratId);
      if (!contract) throw new Error(`Contrat introuvable (${contratId}).`);
      return contract.dateSignature;
    },
  );
}

/** Runs the pure engine once per visible commercial for `period`. */
export function computePayrollLines(
  raw: PayrollRaw,
  period: string,
): PayrollLine[] {
  const { plan, planOf, tauxCabinet, tauxRetrocession } =
    ratesResolverFor(raw)(period);
  const polices = evaluatePolicies(raw);
  return raw.commercials.map((commercial) => ({
    ...calculerRemuneration({
      commercialId: commercial.id,
      periode: period,
      contrats: raw.contracts.filter((c) => c.commercialId === commercial.id),
      versements: raw.payments,
      produits: raw.products,
      plan,
      planOf,
      tauxCabinet,
      tauxRetrocession,
      polices,
    }),
    commercial,
  }));
}

export async function fetchPayrollSnapshot(
  current: User,
  period: string,
): Promise<PayrollSnapshot> {
  const [raw, objectives] = await Promise.all([
    fetchPayrollRaw(current),
    // The objectives table may not be readable yet: fall back to the default.
    fetchObjectives(period).catch(() => []),
  ]);
  return buildPayrollSnapshot(raw, period, objectives);
}

/**
 * Builds the month's snapshot from already-loaded rows: pure, cheap and
 * reusable for a period switch that reuses the cached `raw`.
 */
export function buildPayrollSnapshot(
  raw: PayrollRaw,
  period: string,
  objectives: Array<{ userId: string; targetAmount: number }>,
): PayrollSnapshot {
  const targets: Targets = Object.fromEntries(
    objectives.map((o) => [o.userId, o.targetAmount]),
  );
  const { plan, tauxCabinet } = ratesResolverFor(raw)(period);
  const [profitability] = computeProfitability(profitabilityInputFor(raw), [
    period,
  ]);
  return {
    products: raw.products,
    contracts: raw.contracts,
    payments: raw.payments,
    lines: computePayrollLines(raw, period),
    profitability,
    targets,
    policies: raw.policies,
    agreements: raw.agreements,
    plans: raw.plans,
    plan,
    cabinetRates: Object.fromEntries(
      raw.contracts.map((c) => [c.id, tauxCabinet(c.id)]),
    ),
  };
}

/** Objectives shape returned by `fetchObjectives`, re-exported for callers. */
export type ObjectiveRow = { userId: string; targetAmount: number };

export interface ProfitabilitySnapshot {
  /** One point per period, oldest first. */
  history: ProfitabilityPoint[];
  /** Per-commercial view for the most recent period. */
  commercials: Array<CommercialProfitability & { commercial: User }>;
}

/** Everything the profitability computation needs, from the loaded rows. */
function profitabilityInputFor(raw: PayrollRaw) {
  return {
    commercialIds: raw.commercials.map((c) => c.id),
    contrats: raw.contracts,
    versements: raw.payments,
    produits: raw.products,
    polices: evaluatePolicies(raw),
    ratesFor: ratesResolverFor(raw),
    salairesManagers: raw.managers.length * SALAIRE_MENSUEL_MANAGER,
  };
}

/** Cabinet profitability over `periods` (oldest first) for the visible team. */
export async function fetchProfitability(
  current: User,
  periods: string[],
): Promise<ProfitabilitySnapshot> {
  const raw = await fetchPayrollRaw(current);
  const input = profitabilityInputFor(raw);
  const latest = periods[periods.length - 1];
  const byId = new Map(raw.commercials.map((c) => [c.id, c]));

  return {
    history: computeProfitability(input, periods),
    commercials: computeCommercialProfitability(input, latest).flatMap((row) => {
      const commercial = byId.get(row.commercialId);
      return commercial ? [{ ...row, commercial }] : [];
    }),
  };
}

/** Team production (life + IARD) for each of `periods`, oldest first. */
export async function fetchProductionHistory(
  current: User,
  periods: string[],
): Promise<Array<{ period: string; production: number }>> {
  const raw = await fetchPayrollRaw(current);
  return periods.map((period) => ({
    period,
    production: computePayrollLines(raw, period).reduce((s, l) => s + l.production, 0),
  }));
}

/* --- Writes ---------------------------------------------------------- */

/** Creates a contract and its month-1 payments atomically (SQL function). */
export async function createPayrollContract(
  input: NewPayrollContract,
): Promise<string> {
  const { data, error } = await createClient().rpc("create_payroll_contract", {
    p_commercial: input.commercialId,
    p_product: input.productId,
    p_client: input.clientName,
    p_date: input.signatureDate,
    p_subscription: input.subscriptionAmount,
    p_premium: input.referencePremium,
    p_duration: input.durationMonths,
    p_prospect: input.prospectId ?? null,
    p_insurer: input.insurerId,
  });
  if (error) throw error;
  return data as string;
}

export async function createPayrollPayment(
  contractId: string,
  period: string,
  amount: number,
  createdBy: string,
): Promise<void> {
  const { error } = await createClient().from("payroll_payments").insert({
    contract_id: contractId,
    period,
    amount,
    is_subscription: false,
    created_by: createdBy,
  });
  if (error) throw error;
}

/**
 * Deletes a row by id and checks that something was really deleted: under RLS
 * a refused delete returns no error, only zero rows.
 */
async function deleteRowById(
  table: "payroll_contracts" | "payroll_policies",
  id: string,
): Promise<void> {
  const { data, error } = await createClient()
    .from(table)
    .delete()
    .eq("id", id)
    .select("id");
  if (error) throw error;
  if (!data || data.length === 0) {
    throw new Error("Suppression refusée : droits insuffisants.");
  }
}

/** Deletes a life contract and its payments (admin level only, RLS). */
export function deletePayrollContract(id: string): Promise<void> {
  return deleteRowById("payroll_contracts", id);
}

/** Deletes an IARD policy (admin level only, RLS). */
export function deletePayrollPolicy(id: string): Promise<void> {
  return deleteRowById("payroll_policies", id);
}

/** Records an IARD policy (manager/admin on their scope — enforced by RLS). */
export async function createPayrollPolicy(
  input: NewPayrollPolicy,
): Promise<void> {
  const { error } = await createClient().from("payroll_policies").insert({
    commercial_id: input.commercialId,
    client_id: input.clientId ?? null,
    product_id: input.productId,
    client_name: input.clientName,
    reference: input.reference,
    effective_date: input.effectiveDate,
    expiry_date: input.expiryDate,
    prime_nette: input.primeNette,
    fga: input.fga,
    taxes: input.taxes,
    accessories: input.accessories,
    prime_ttc: input.primeTtc,
    created_by: input.createdBy,
  });
  if (error) throw error;
}

export interface NewPayrollProduct {
  insurerId: string;
  label: string;
  productType: ProductType;
  segment: ProductSegment;
  commissionMode: CommissionMode;
  assietteType: ProduitInput["assietteType"];
  frequence: ProduitInput["frequenceCotisation"];
  defaultSubscription: number;
  minPayment: number;
}

/** Stable unique code from the label, e.g. "NSIA Études" -> "NSIA_ETUDES". */
function productCode(label: string): string {
  return label
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/** Adds a product to the catalogue (admin only — enforced by RLS). */
export async function createPayrollProduct(
  input: NewPayrollProduct,
): Promise<void> {
  const { error } = await createClient().from("payroll_products").insert({
    code: `${productCode(input.label)}_${input.insurerId.replace("ins-", "").toUpperCase()}`,
    label: input.label,
    insurer_id: input.insurerId,
    product_type: input.productType,
    segment: input.segment,
    commission_mode: input.commissionMode,
    assiette_type: input.assietteType,
    frequency: input.frequence,
    default_subscription: input.defaultSubscription,
    min_payment: input.minPayment,
  });
  if (error) throw error;
}
