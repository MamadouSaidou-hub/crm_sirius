"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Printer } from "lucide-react";
import { toast } from "sonner";
import { useMockUser } from "@/lib/mock-auth";
import { seesAllPayroll } from "@/lib/permissions";
import { fetchClosing, type PayrollClosing } from "@/lib/data/closings";
import {
  fetchPayrollSnapshot,
  fetchProductionHistory,
  type PayrollSnapshot,
} from "@/lib/data/payroll";
import { recentPeriods } from "@/lib/data/performance";
import { downloadTextFile } from "@/lib/download";
import { monthName } from "@/lib/payroll/closing";
import { periodsEndingAt } from "@/lib/payroll/objectives";
import {
  buildProductionCsv,
  buildProductionReport,
  variation,
} from "@/lib/payroll/production-report";
import { formatNumber } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { Forbidden } from "@/components/shared/forbidden";
import { PeriodSelector } from "@/components/performance/period-selector";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

/** The report is normally made for the month that just ended. */
const DEFAULT_PERIOD = recentPeriods(2)[1];

const TH = "border-b-2 border-neutral-800 px-2 py-2 text-xs font-semibold uppercase text-neutral-600";
const TD = "border-b border-neutral-200 px-2 py-1.5";

/** Keeps bar colours in the printed / PDF version. */
const KEEP_COLORS: CSSProperties = {
  printColorAdjust: "exact",
  WebkitPrintColorAdjust: "exact",
};

function fcfa(amount: number): string {
  return formatNumber(Math.round(amount));
}

function pct(ratio: number): string {
  return `${Math.round(ratio * 100)} %`;
}

/** "+12 %" / "-8 %" / "—" */
function signed(ratio: number | null): string {
  if (ratio === null) return "—";
  const value = Math.round(ratio * 100);
  return `${value > 0 ? "+" : ""}${value} %`;
}

function Bar({ ratio, className }: { ratio: number; className: string }) {
  return (
    <div className="h-2.5 w-full rounded-sm bg-neutral-100" style={KEEP_COLORS}>
      <div
        className={`h-full rounded-sm ${className}`}
        style={{ width: `${Math.min(Math.max(ratio, 0), 1) * 100}%`, ...KEEP_COLORS }}
      />
    </div>
  );
}

function shortMonth(period: string): string {
  return new Date(`${period}-01T12:00:00`).toLocaleDateString("fr-FR", { month: "short" });
}

export default function ProductionReportPage() {
  const { user } = useMockUser();
  const allowed = seesAllPayroll(user.role);
  const [period, setPeriod] = useState(DEFAULT_PERIOD);
  const [snapshot, setSnapshot] = useState<PayrollSnapshot | null>(null);
  const [closing, setClosing] = useState<PayrollClosing | null>(null);
  const [history, setHistory] = useState<Array<{ period: string; production: number }>>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!allowed) return;
    let active = true;
    Promise.all([
      fetchPayrollSnapshot(user, period),
      fetchClosing(period).catch(() => null),
      fetchProductionHistory(user, periodsEndingAt(period, 6)),
    ])
      .then(([data, closingRecord, trend]) => {
        if (!active) return;
        setSnapshot(data);
        setClosing(closingRecord);
        setHistory(trend);
        setFailed(false);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [allowed, user, period]);

  const report = useMemo(() => {
    if (!snapshot) return null;
    return buildProductionReport({
      lines: snapshot.lines,
      targets: snapshot.targets,
      contractProduct: new Map(snapshot.contracts.map((c) => [c.id, c.produitId])),
      policyProduct: new Map(snapshot.policies.map((p) => [p.id, p.produitId])),
      productLabel: new Map(snapshot.products.map((p) => [p.id, p.label])),
    });
  }, [snapshot]);

  if (!allowed) {
    return <Forbidden message="Le rapport de production est réservé à la direction et à la gestion." />;
  }

  const hasData = !!report && report.totals.total > 0;
  const reference = `PROD-${period}`;
  const closedLabel = closing
    ? `Mois clôturé le ${new Date(closing.closedAt).toLocaleDateString("fr-FR")}`
    : "Chiffres provisoires — mois non clôturé";
  const previous = history.length >= 2 ? history[history.length - 2].production : 0;
  const evolution = report ? variation(report.totals.total, previous) : null;
  const maxTrend = Math.max(1, ...history.map((h) => h.production));
  const top = report?.rows[0];
  const topProduct = report?.products[0];

  const exportCsv = () => {
    if (!report) return;
    downloadTextFile(`production-${period}.csv`, buildProductionCsv(period, report));
    toast.success(`Export de ${period} téléchargé`);
  };

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2 print:hidden">
        <Link href="/payroll">
          <ArrowLeft className="h-4 w-4" />
          Paie
        </Link>
      </Button>
      <div className="print:hidden">
        <PageHeader
          title="Rapport de production"
          description="Synthèse mensuelle à transmettre à la direction générale"
          actions={
            <>
              <PeriodSelector value={period} onChange={setPeriod} />
              <Button size="sm" variant="outline" disabled={!hasData} onClick={exportCsv}>
                <Download className="h-4 w-4" />
                Excel (CSV)
              </Button>
              <Button size="sm" disabled={!hasData} onClick={() => window.print()}>
                <Printer className="h-4 w-4" />
                Imprimer / PDF
              </Button>
            </>
          }
        />
        {failed && (
          <p className="mt-4 rounded-md border border-sirius-danger/40 bg-sirius-danger/10 p-3 text-sm text-sirius-danger">
            Impossible de charger la production de ce mois.
          </p>
        )}
      </div>

      {!report ? (
        !failed && <Skeleton className="h-96 w-full" />
      ) : !hasData ? (
        <p className="text-sm text-muted-foreground">Aucune production enregistrée pour ce mois.</p>
      ) : (
        <div className="print-sheet mx-auto max-w-4xl overflow-x-auto rounded-md bg-white p-6 text-sm text-black sm:p-10">
          <header className="flex items-start justify-between border-b-2 border-neutral-800 pb-4">
            <div>
              <p className="text-2xl font-bold tracking-wide">
                SIRIUS <span className="text-sky-600">ASSURANCES</span>
              </p>
              <p className="text-xs text-neutral-500">Cabinet de courtage agréé — Dakar, Sénégal</p>
            </div>
            <div className="text-right">
              <p className="text-lg font-semibold">Rapport de production</p>
              <p className="capitalize">{monthName(period)}</p>
              <p className="text-xs text-neutral-500">Réf. {reference}</p>
            </div>
          </header>

          <section className="grid grid-cols-2 gap-4 py-5 sm:grid-cols-4">
            <div>
              <p className="text-xs uppercase text-neutral-500">Production totale</p>
              <p className="text-xl font-bold">{fcfa(report.totals.total)} F</p>
              <p className="text-xs text-neutral-500">{signed(evolution)} vs mois précédent</p>
            </div>
            <div>
              <p className="text-xs uppercase text-neutral-500">Objectif collectif</p>
              <p className="text-xl font-bold">{pct(report.totals.achievement)}</p>
              <p className="text-xs text-neutral-500">sur {fcfa(report.totals.target)} F</p>
            </div>
            <div>
              <p className="text-xs uppercase text-neutral-500">Objectifs atteints</p>
              <p className="text-xl font-bold">
                {report.totals.reached} / {report.rows.length}
              </p>
              <p className="text-xs text-neutral-500">commerciaux</p>
            </div>
            <div>
              <p className="text-xs uppercase text-neutral-500">Commission cabinet</p>
              <p className="text-xl font-bold">{fcfa(report.totals.commissionCabinet)} F</p>
              <p className="text-xs text-neutral-500">générée par la production</p>
            </div>
          </section>

          <section className="avoid-break rounded-md border border-neutral-200 bg-neutral-50 p-3 text-xs" style={KEEP_COLORS}>
            <p className="mb-1 font-semibold uppercase">Points clés</p>
            <ul className="list-disc space-y-0.5 pl-4">
              {top && (
                <li>
                  Meilleure production : <strong>{top.name}</strong> avec {fcfa(top.total)} F
                  ({pct(top.achievement)} de son objectif).
                </li>
              )}
              {topProduct && (
                <li>
                  Produit le plus vendu : <strong>{topProduct.label}</strong> —{" "}
                  {fcfa(topProduct.production)} F ({pct(topProduct.share)} de la production).
                </li>
              )}
              <li>
                Répartition : vie / retraite {fcfa(report.totals.vie)} F, IARD {fcfa(report.totals.iard)} F.
              </li>
              <li>
                {report.totals.contracts} contrat(s) vie encaissé(s) et {report.totals.policies} police(s)
                IARD émise(s).
              </li>
            </ul>
          </section>

          <section className="mt-6">
            <h2 className="mb-2 text-sm font-bold uppercase">1. Production par commercial</h2>
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left">
                  <th className={TH}>#</th>
                  <th className={TH}>Commercial</th>
                  <th className={`${TH} text-right`}>Vie (versements)</th>
                  <th className={`${TH} text-right`}>IARD (primes TTC)</th>
                  <th className={`${TH} text-right`}>Production</th>
                  <th className={`${TH} text-right`}>Objectif</th>
                  <th className={TH}>Atteinte</th>
                  <th className={`${TH} text-right`}>Comm. cabinet</th>
                </tr>
              </thead>
              <tbody>
                {report.rows.map((r, index) => (
                  <tr key={r.commercialId}>
                    <td className={`${TD} text-neutral-500`}>{index + 1}</td>
                    <td className={`${TD} font-medium`}>{r.name}</td>
                    <td className={`${TD} text-right`}>{fcfa(r.vie)}</td>
                    <td className={`${TD} text-right`}>{fcfa(r.iard)}</td>
                    <td className={`${TD} text-right font-semibold`}>{fcfa(r.total)}</td>
                    <td className={`${TD} text-right`}>{fcfa(r.target)}</td>
                    <td className={`${TD} w-32`}>
                      <div className="flex items-center gap-2">
                        <Bar
                          ratio={r.achievement}
                          className={r.achievement >= 1 ? "bg-emerald-600" : "bg-sky-600"}
                        />
                        <span className="w-10 text-right text-xs">{pct(r.achievement)}</span>
                      </div>
                    </td>
                    <td className={`${TD} text-right`}>{fcfa(r.commissionCabinet)}</td>
                  </tr>
                ))}
                <tr className="bg-neutral-100 font-bold" style={KEEP_COLORS}>
                  <td className="px-2 py-2" />
                  <td className="px-2 py-2">TOTAL</td>
                  <td className="px-2 py-2 text-right">{fcfa(report.totals.vie)}</td>
                  <td className="px-2 py-2 text-right">{fcfa(report.totals.iard)}</td>
                  <td className="px-2 py-2 text-right">{fcfa(report.totals.total)}</td>
                  <td className="px-2 py-2 text-right">{fcfa(report.totals.target)}</td>
                  <td className="px-2 py-2 text-xs">{pct(report.totals.achievement)}</td>
                  <td className="px-2 py-2 text-right">{fcfa(report.totals.commissionCabinet)}</td>
                </tr>
              </tbody>
            </table>
            <p className="mt-2 text-xs text-neutral-500">
              Montants en FCFA. Production = versements vie / retraite du mois + primes TTC des polices
              IARD prenant effet dans le mois. La commission du cabinet est celle perçue des
              compagnies sur cette production : ce n&apos;est pas la rémunération des commerciaux.
            </p>
          </section>

          <section className="avoid-break mt-8">
            <h2 className="mb-2 text-sm font-bold uppercase">2. Production par produit</h2>
            <table className="w-full">
              <thead>
                <tr className="text-left">
                  <th className={TH}>Produit</th>
                  <th className={`${TH} text-right`}>Production</th>
                  <th className={`${TH} text-right`}>Nombre</th>
                  <th className={TH}>Part</th>
                </tr>
              </thead>
              <tbody>
                {report.products.map((p) => (
                  <tr key={p.productId}>
                    <td className={`${TD} font-medium`}>{p.label}</td>
                    <td className={`${TD} text-right`}>{fcfa(p.production)}</td>
                    <td className={`${TD} text-right`}>{p.count}</td>
                    <td className={`${TD} w-40`}>
                      <div className="flex items-center gap-2">
                        <Bar ratio={p.share} className="bg-sky-600" />
                        <span className="w-10 text-right text-xs">{pct(p.share)}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="avoid-break mt-8">
            <h2 className="mb-2 text-sm font-bold uppercase">3. Évolution sur 6 mois</h2>
            <div className="flex h-36 items-end gap-3 border-b border-neutral-300 px-2">
              {history.map((h) => (
                <div key={h.period} className="flex flex-1 flex-col items-center justify-end gap-1">
                  <span className="text-[10px] text-neutral-600">{fcfa(h.production)}</span>
                  <div
                    className={`w-full rounded-t-sm ${h.period === period ? "bg-sky-600" : "bg-neutral-300"}`}
                    style={{ height: `${(h.production / maxTrend) * 100}px`, ...KEEP_COLORS }}
                  />
                </div>
              ))}
            </div>
            <div className="flex gap-3 px-2 pt-1">
              {history.map((h) => (
                <span key={h.period} className="flex-1 text-center text-xs capitalize text-neutral-500">
                  {shortMonth(h.period)}
                </span>
              ))}
            </div>
          </section>

          <footer className="mt-10 border-t border-neutral-300 pt-3 text-xs text-neutral-500">
            Document généré par Sirius CRM le {new Date().toLocaleDateString("fr-FR")} — {reference} —{" "}
            {closedLabel}.
          </footer>
        </div>
      )}
    </div>
  );
}
