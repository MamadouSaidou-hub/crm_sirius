import { describe, expect, it } from "vitest";
import {
  buildReconciliation,
  type InsurerPaymentInput,
  type ReconciliationLineInput,
} from "@/lib/payroll/insurer-reconciliation";
import type { ContratDetail } from "@/lib/payroll/engine";
import type { PolicyEvaluated } from "@/lib/payroll/policies";

function contract(over: Partial<ContratDetail>): ContratDetail {
  return {
    contratId: "c-1",
    age: 1,
    eligible: true,
    motifExclusion: null,
    assiette: 100_000,
    tauxCabinet: 0.1,
    retrocession: 0.2,
    tauxCommission: 0.02,
    commissionAcquisition: 2_000,
    production: 100_000,
    primePerformance: 0,
    ...over,
  };
}

function policy(over: Partial<PolicyEvaluated>): PolicyEvaluated {
  return {
    policyId: "p-1",
    commercialId: "u-1",
    periode: "2026-11",
    base: "prime_nette",
    assiette: 90_000,
    tauxCabinet: 0.2,
    partAccessoires: 0,
    accessoires: 0,
    production: 100_000,
    commissionCabinet: 18_000,
    retrocession: 0.2,
    commissionCommercial: 3_600,
    ...over,
  };
}

function line(over: Partial<ReconciliationLineInput>): ReconciliationLineInput {
  return {
    commercialId: "u-1",
    commercialName: "Awa Diop",
    contrats: [],
    polices: [],
    ...over,
  };
}

const maps = {
  contracts: new Map([
    ["c-1", { insurerId: "nsia", clientName: "Client Un", productLabel: "NSIA Études" }],
    ["c-2", { insurerId: "nsia", clientName: "Client Deux", productLabel: "NSIA Études" }],
    ["c-3", { insurerId: "askia", clientName: "Client Trois", productLabel: "Retraite" }],
  ]),
  policies: new Map([
    ["p-1", { insurerId: "nsia", clientName: "Assuré NSIA", productLabel: "Auto NSIA", effectiveDate: "2026-11-10" }],
    ["p-2", { insurerId: "askia", clientName: "Assuré ASKIA", productLabel: "Auto ASKIA", effectiveDate: "2026-11-12" }],
  ]),
  insurerName: new Map([
    ["nsia", "NSIA"],
    ["askia", "ASKIA"],
    ["axa", "AXA"],
  ]),
};

describe("buildReconciliation", () => {
  it("groups the cabinet's commissions per insurer", () => {
    const report = buildReconciliation({
      ...maps,
      payments: [],
      lines: [
        line({
          contrats: [
            contract({ contratId: "c-1", assiette: 100_000, tauxCabinet: 0.1 }),
            contract({ contratId: "c-2", assiette: 50_000, tauxCabinet: 0.1 }),
            contract({ contratId: "c-3", assiette: 60_000, tauxCabinet: 0.15 }),
          ],
          polices: [policy({ policyId: "p-1", commissionCabinet: 18_000 })],
        }),
      ],
    });
    const nsia = report.rows.find((r) => r.insurerId === "nsia");
    const askia = report.rows.find((r) => r.insurerId === "askia");
    // NSIA: 100 000 x 10 % + 50 000 x 10 % + 18 000 = 33 000
    expect(nsia?.commissionDue).toBe(33_000);
    expect(askia?.commissionDue).toBe(9_000);
    // Ordered by amount due, biggest first.
    expect(report.rows.map((r) => r.insurerId)).toEqual(["nsia", "askia"]);
    expect(report.totals.commissionDue).toBe(42_000);
    expect(report.totals.pending).toBe(2);
  });

  it("skips out-of-scope contracts", () => {
    const report = buildReconciliation({
      ...maps,
      payments: [],
      lines: [
        line({
          contrats: [
            contract({ contratId: "c-1", eligible: false, production: 0, assiette: 0, tauxCabinet: 0 }),
          ],
        }),
      ],
    });
    expect(report.rows).toEqual([]);
  });

  it("flags matched / shortfall / excess", () => {
    const payments: InsurerPaymentInput[] = [
      { insurerId: "nsia", amountReceived: 33_000, receivedAt: "2026-12-05", note: null },
      { insurerId: "askia", amountReceived: 7_000, receivedAt: null, note: "acompte" },
      { insurerId: "axa", amountReceived: 2_000, receivedAt: null, note: null },
    ];
    const report = buildReconciliation({
      ...maps,
      payments,
      lines: [
        line({
          contrats: [
            contract({ contratId: "c-1", assiette: 100_000, tauxCabinet: 0.1 }),
            contract({ contratId: "c-2", assiette: 50_000, tauxCabinet: 0.1 }),
            contract({ contratId: "c-3", assiette: 60_000, tauxCabinet: 0.15 }),
          ],
          polices: [policy({ policyId: "p-1", commissionCabinet: 18_000 })],
        }),
      ],
    });
    const nsia = report.rows.find((r) => r.insurerId === "nsia");
    const askia = report.rows.find((r) => r.insurerId === "askia");
    const axa = report.rows.find((r) => r.insurerId === "axa");
    expect(nsia?.status).toBe("matched");
    expect(nsia?.gap).toBe(0);
    expect(askia?.status).toBe("shortfall");
    expect(askia?.gap).toBe(2_000);
    expect(axa?.status).toBe("excess");
    expect(axa?.gap).toBe(-2_000);
    expect(report.totals.matched).toBe(1);
    expect(report.totals.mismatched).toBe(2);
    expect(report.totals.pending).toBe(0);
    expect(report.totals.gap).toBe(42_000 - 42_000);
    expect(report.totals.commissionReceived).toBe(42_000);
  });

  it("lists the contracts and policies behind each insurer's figure", () => {
    const report = buildReconciliation({
      ...maps,
      payments: [],
      lines: [
        line({
          contrats: [contract({ contratId: "c-1" })],
          polices: [policy({ policyId: "p-1" })],
        }),
      ],
    });
    const nsia = report.rows.find((r) => r.insurerId === "nsia");
    expect(nsia?.contracts.map((c) => c.clientName)).toEqual(["Client Un"]);
    expect(nsia?.policies.map((p) => p.clientName)).toEqual(["Assuré NSIA"]);
  });
});
