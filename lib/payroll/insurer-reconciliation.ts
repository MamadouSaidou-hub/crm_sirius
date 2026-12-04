/**
 * Reconciliation of what each insurer owes the cabinet for a month against
 * what they actually paid: the engine's computed commissions on one side,
 * the recorded payments on the other, with the gap in the middle.
 *
 * Pure and DB-free: the loader fetches the inputs and this module builds the
 * view the page renders.
 */

import type { ContratDetail, RemunerationResult } from "@/lib/payroll/engine";
import type { PolicyEvaluated } from "@/lib/payroll/policies";

export interface ReconciliationContract {
  contractId: string;
  commercialName: string;
  clientName: string;
  productLabel: string;
  commissionCabinet: number;
}

export interface ReconciliationPolicy {
  policyId: string;
  commercialName: string;
  clientName: string;
  productLabel: string;
  effectiveDate: string;
  commissionCabinet: number;
}

/** What happened at the end of the comparison. */
export type ReconciliationStatus =
  | "pending" // nothing recorded yet
  | "matched" // received = due, to the franc
  | "shortfall" // received < due
  | "excess"; // received > due

export interface ReconciliationRow {
  insurerId: string;
  insurerName: string;
  /** What the CRM says the cabinet is owed for the month. */
  commissionDue: number;
  /** What the cabinet recorded as received, null when not recorded yet. */
  commissionReceived: number | null;
  /** due − received (0 while nothing is recorded). */
  gap: number;
  status: ReconciliationStatus;
  /** Date the money was received (optional, informational only). */
  receivedAt: string | null;
  note: string | null;
  contracts: ReconciliationContract[];
  policies: ReconciliationPolicy[];
}

export interface ReconciliationReport {
  rows: ReconciliationRow[];
  totals: {
    commissionDue: number;
    commissionReceived: number;
    gap: number;
    /** Count of insurers whose amount has not been recorded. */
    pending: number;
    /** Count of insurers whose received amount matches the due. */
    matched: number;
    /** Count of insurers with a non-zero gap. */
    mismatched: number;
  };
}

export interface ReconciliationLineInput extends Pick<RemunerationResult, "contrats" | "polices"> {
  commercialId: string;
  commercialName: string;
}

export interface InsurerPaymentInput {
  insurerId: string;
  amountReceived: number;
  receivedAt: string | null;
  note: string | null;
}

export interface ReconciliationInput {
  lines: ReconciliationLineInput[];
  payments: InsurerPaymentInput[];
  /** contract id -> { insurerId, clientName, productLabel } */
  contracts: ReadonlyMap<string, { insurerId: string; clientName: string; productLabel: string }>;
  /** policy id -> { insurerId, clientName, productLabel, effectiveDate } */
  policies: ReadonlyMap<
    string,
    { insurerId: string; clientName: string; productLabel: string; effectiveDate: string }
  >;
  /** insurer id -> short name */
  insurerName: ReadonlyMap<string, string>;
}

const sum = (values: number[]): number => values.reduce((s, v) => s + v, 0);

/** Positive gap > 1 F = shortfall; negative < −1 F = excess; otherwise matched. */
function classify(due: number, received: number | null): ReconciliationStatus {
  if (received === null) return "pending";
  const diff = Math.round((due - received) * 100) / 100;
  if (Math.abs(diff) <= 1) return "matched";
  return diff > 0 ? "shortfall" : "excess";
}

export function buildReconciliation(input: ReconciliationInput): ReconciliationReport {
  const paymentByInsurer = new Map(input.payments.map((p) => [p.insurerId, p]));

  // Accumulate due commissions per insurer.
  const byInsurer = new Map<
    string,
    {
      contracts: ReconciliationContract[];
      policies: ReconciliationPolicy[];
    }
  >();
  const ensure = (insurerId: string) => {
    const existing = byInsurer.get(insurerId);
    if (existing) return existing;
    const created = { contracts: [] as ReconciliationContract[], policies: [] as ReconciliationPolicy[] };
    byInsurer.set(insurerId, created);
    return created;
  };

  for (const line of input.lines) {
    for (const c of line.contrats) {
      if (!c.eligible || c.production <= 0) continue;
      const info = input.contracts.get(c.contratId);
      if (!info) continue;
      ensure(info.insurerId).contracts.push({
        contractId: c.contratId,
        commercialName: line.commercialName,
        clientName: info.clientName,
        productLabel: info.productLabel,
        commissionCabinet: c.assiette * c.tauxCabinet,
      });
    }
    for (const p of line.polices) {
      const info = input.policies.get(p.policyId);
      if (!info) continue;
      ensure(info.insurerId).policies.push({
        policyId: p.policyId,
        commercialName: line.commercialName,
        clientName: info.clientName,
        productLabel: info.productLabel,
        effectiveDate: info.effectiveDate,
        commissionCabinet: p.commissionCabinet,
      });
    }
  }

  // Also include insurers that have a recorded payment but no commission due
  // (overpayment, catching-up on a past month, etc.).
  for (const insurerId of paymentByInsurer.keys()) ensure(insurerId);

  const rows: ReconciliationRow[] = [];
  for (const [insurerId, bucket] of byInsurer) {
    const commissionDue = sum([
      ...bucket.contracts.map((c) => c.commissionCabinet),
      ...bucket.policies.map((p) => p.commissionCabinet),
    ]);
    const payment = paymentByInsurer.get(insurerId) ?? null;
    const commissionReceived = payment?.amountReceived ?? null;
    const gap = commissionReceived === null ? 0 : commissionDue - commissionReceived;
    rows.push({
      insurerId,
      insurerName: input.insurerName.get(insurerId) ?? insurerId,
      commissionDue,
      commissionReceived,
      gap: Math.round(gap * 100) / 100,
      status: classify(commissionDue, commissionReceived),
      receivedAt: payment?.receivedAt ?? null,
      note: payment?.note ?? null,
      contracts: bucket.contracts.sort((a, b) =>
        a.clientName.localeCompare(b.clientName, "fr"),
      ),
      policies: bucket.policies.sort(
        (a, b) =>
          a.effectiveDate.localeCompare(b.effectiveDate) ||
          a.clientName.localeCompare(b.clientName, "fr"),
      ),
    });
  }

  rows.sort((a, b) => b.commissionDue - a.commissionDue || a.insurerName.localeCompare(b.insurerName, "fr"));

  const commissionReceivedTotal = sum(
    rows.map((r) => r.commissionReceived ?? 0),
  );
  const commissionDueTotal = sum(rows.map((r) => r.commissionDue));
  return {
    rows,
    totals: {
      commissionDue: commissionDueTotal,
      commissionReceived: commissionReceivedTotal,
      gap: Math.round((commissionDueTotal - commissionReceivedTotal) * 100) / 100,
      pending: rows.filter((r) => r.status === "pending").length,
      matched: rows.filter((r) => r.status === "matched").length,
      mismatched: rows.filter((r) => r.status === "shortfall" || r.status === "excess").length,
    },
  };
}
