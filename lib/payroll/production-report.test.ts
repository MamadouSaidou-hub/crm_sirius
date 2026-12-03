import { describe, expect, it } from "vitest";
import {
  buildProductionCsv,
  buildProductionReport,
  variation,
  type ProductionLineInput,
} from "@/lib/payroll/production-report";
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

function line(over: Partial<ProductionLineInput>): ProductionLineInput {
  return {
    commercialId: "u-1",
    commercial: { name: "Awa Diop" },
    periode: "2026-11",
    baseFixe: 15_000,
    production: 0,
    productionPolices: 0,
    primePerformance: 0,
    commissionAcquisitionTotale: 0,
    commissionPolices: 0,
    total: 15_000,
    contrats: [],
    polices: [],
    ...over,
  };
}

const maps = {
  contractProduct: new Map([
    ["c-1", "prod-etudes"],
    ["c-2", "prod-etudes"],
    ["c-3", "prod-retraite"],
  ]),
  policyProduct: new Map([["p-1", "prod-auto"]]),
  productLabel: new Map([
    ["prod-etudes", "NSIA Etudes"],
    ["prod-retraite", "Retraite simple"],
    ["prod-auto", "Auto NSIA"],
  ]),
};

describe("buildProductionReport", () => {
  const report = buildProductionReport({
    ...maps,
    targets: { "u-1": 400_000 },
    lines: [
      line({
        production: 300_000,
        productionPolices: 100_000,
        contrats: [
          contract({ contratId: "c-1", production: 100_000 }),
          contract({ contratId: "c-2", production: 100_000 }),
          contract({ contratId: "c-3", eligible: false, production: 0, assiette: 0, tauxCabinet: 0 }),
        ],
        polices: [policy({})],
      }),
      line({
        commercialId: "u-2",
        commercial: { name: "Moussa Fall" },
        production: 600_000,
        contrats: [contract({ contratId: "c-3", production: 600_000, assiette: 600_000, tauxCabinet: 0.15 })],
      }),
    ],
  });

  it("sorts commercials by production, best first", () => {
    expect(report.rows.map((r) => r.name)).toEqual(["Moussa Fall", "Awa Diop"]);
  });

  it("splits life and IARD production", () => {
    const awa = report.rows.find((r) => r.commercialId === "u-1");
    expect(awa?.vie).toBe(200_000);
    expect(awa?.iard).toBe(100_000);
    expect(awa?.total).toBe(300_000);
  });

  it("measures the achievement against the set or default objective", () => {
    const awa = report.rows.find((r) => r.commercialId === "u-1");
    const moussa = report.rows.find((r) => r.commercialId === "u-2");
    expect(awa?.target).toBe(400_000);
    expect(awa?.achievement).toBeCloseTo(0.75);
    expect(moussa?.target).toBe(500_000);
    expect(report.totals.reached).toBe(1);
  });

  it("sums the cabinet commission of life contracts and IARD policies", () => {
    const awa = report.rows.find((r) => r.commercialId === "u-1");
    // 2 x (100 000 x 10 %) + 18 000
    expect(awa?.commissionCabinet).toBe(38_000);
    expect(report.totals.commissionCabinet).toBe(38_000 + 90_000);
  });

  it("groups the production by product", () => {
    expect(report.products.map((p) => [p.label, p.production, p.count])).toEqual([
      ["Retraite simple", 600_000, 1],
      ["NSIA Etudes", 200_000, 2],
      ["Auto NSIA", 100_000, 1],
    ]);
    expect(report.products[0].share).toBeCloseTo(600_000 / 900_000);
  });

  it("totals the team", () => {
    expect(report.totals.total).toBe(900_000);
    expect(report.totals.vie).toBe(800_000);
    expect(report.totals.iard).toBe(100_000);
    expect(report.totals.target).toBe(900_000);
    expect(report.totals.achievement).toBeCloseTo(1);
  });

  it("handles an empty team", () => {
    const empty = buildProductionReport({ ...maps, targets: {}, lines: [] });
    expect(empty.totals.total).toBe(0);
    expect(empty.totals.achievement).toBe(0);
  });
});

describe("variation", () => {
  it("returns the relative change", () => {
    expect(variation(120, 100)).toBeCloseTo(0.2);
    expect(variation(80, 100)).toBeCloseTo(-0.2);
  });

  it("is null without a previous amount", () => {
    expect(variation(100, 0)).toBeNull();
  });
});

describe("buildProductionCsv", () => {
  it("writes the commercials, the total and the products", () => {
    const report = buildProductionReport({
      ...maps,
      targets: {},
      lines: [line({ production: 600_000, contrats: [contract({ contratId: "c-3", production: 600_000 })] })],
    });
    const rows = buildProductionCsv("2026-11", report).split("\r\n");
    expect(rows[0]).toBe("Production des commerciaux — 2026-11");
    expect(rows).toContain("Awa Diop;600000;0;600000;500000;120 %;10000;1;0");
    expect(rows).toContain("TOTAL;600000;0;600000;500000;120 %;10000;1;0");
    expect(rows).toContain("Retraite simple;600000;1;100 %");
  });
});
