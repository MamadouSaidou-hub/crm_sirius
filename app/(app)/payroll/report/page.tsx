"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Lock, Printer, TriangleAlert } from "lucide-react";
import { useMockUser } from "@/lib/mock-auth";
import { seesAllPayroll } from "@/lib/permissions";
import { fetchClosing, type PayrollClosing } from "@/lib/data/closings";
import { fetchPayrollSnapshot, type PayrollSnapshot } from "@/lib/data/payroll";
import { recentPeriods } from "@/lib/data/performance";
import { monthName } from "@/lib/payroll/closing";
import { targetOf } from "@/lib/payroll/objectives";
import { formatNumber } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { Forbidden } from "@/components/shared/forbidden";
import { PeriodSelector } from "@/components/performance/period-selector";
import { formatRate, formatRateSplit } from "@/components/payroll/payroll-explainer";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

/** The report is normally made for the month that just ended. */
const DEFAULT_PERIOD = recentPeriods(2)[1];

const TH = "border-b-2 border-neutral-800 px-2 py-2 text-xs font-semibold uppercase text-neutral-600";
const TD = "border-b border-neutral-200 px-2 py-1.5";

function fcfa(amount: number): string {
  return formatNumber(amount);
}

export default function PayrollReportPage() {
  const { user } = useMockUser();
  const allowed = seesAllPayroll(user.role);
  const [period, setPeriod] = useState(DEFAULT_PERIOD);
  const [snapshot, setSnapshot] = useState<PayrollSnapshot | null>(null);
  const [closing, setClosing] = useState<PayrollClosing | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!allowed) return;
    let active = true;
    Promise.all([
      fetchPayrollSnapshot(user, period),
      fetchClosing(period).catch(() => null),
    ])
      .then(([data, closingRecord]) => {
        if (!active) return;
        setSnapshot(data);
        setClosing(closingRecord);
        setFailed(false);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [allowed, user, period]);

  if (!allowed) {
    return <Forbidden message="Le rapport de paie est réservé à la direction et à la gestion." />;
  }

  const lines = snapshot?.lines ?? [];
  const contractName = new Map((snapshot?.contracts ?? []).map((c) => [c.id, c.clientName]));
  const policyById = new Map((snapshot?.policies ?? []).map((p) => [p.id, p]));
  const productLabel = new Map((snapshot?.products ?? []).map((p) => [p.id, p.label]));
  const sum = (pick: (l: (typeof lines)[number]) => number) =>
    lines.reduce((s, l) => s + pick(l), 0);
  const totalPay = sum((l) => l.total);
  const reference = `PAIE-${period}`;
  const closedLabel = closing
    ? `Clôturé le ${new Date(closing.closedAt).toLocaleDateString("fr-FR")}${closing.closedByName ? ` par ${closing.closedByName}` : ""}`
    : "Provisoire — mois non clôturé";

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
          title="Rapport de paie"
          description="Document à faire valider par la direction avant paiement"
          actions={
            <>
              <PeriodSelector value={period} onChange={setPeriod} />
              <Button size="sm" disabled={!snapshot || lines.length === 0} onClick={() => window.print()}>
                <Printer className="h-4 w-4" />
                Imprimer / PDF
              </Button>
            </>
          }
        />
        {snapshot && !closing && (
          <p className="mt-4 flex items-start gap-2 rounded-md border border-sirius-warning/40 bg-sirius-warning/10 p-3 text-sm">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-sirius-warning" />
            <span>
              Ce mois n&apos;est pas encore clôturé : le rapport sera marqué « provisoire ».
              Clôturez le mois dans la page Paie avant de l&apos;envoyer au boss, pour que les montants soient figés.
            </span>
          </p>
        )}
        {failed && (
          <p className="mt-4 rounded-md border border-sirius-danger/40 bg-sirius-danger/10 p-3 text-sm text-sirius-danger">
            Impossible de charger la paie de ce mois.
          </p>
        )}
      </div>

      {!snapshot ? (
        !failed && <Skeleton className="h-96 w-full" />
      ) : lines.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun commercial pour ce mois.</p>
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
              <p className="text-lg font-semibold">Rapport de paie des commerciaux</p>
              <p className="capitalize">{monthName(period)}</p>
              <p className="text-xs text-neutral-500">Réf. {reference}</p>
            </div>
          </header>

          <section className="grid grid-cols-3 gap-4 py-5">
            <div>
              <p className="text-xs uppercase text-neutral-500">Total à payer</p>
              <p className="text-xl font-bold">{fcfa(totalPay)} FCFA</p>
            </div>
            <div>
              <p className="text-xs uppercase text-neutral-500">Commerciaux</p>
              <p className="text-xl font-bold">{lines.length}</p>
            </div>
            <div className="text-right">
              <p className="text-xs uppercase text-neutral-500">Statut</p>
              <p className="inline-flex items-center gap-1 font-semibold">
                {closing && <Lock className="h-3.5 w-3.5" />}
                {closedLabel}
              </p>
            </div>
          </section>

          <section>
            <h2 className="mb-2 text-sm font-bold uppercase">1. Récapitulatif par commercial</h2>
            <table className="w-full">
              <thead>
                <tr className="text-left">
                  <th className={TH}>Commercial</th>
                  <th className={`${TH} text-right`}>Production</th>
                  <th className={`${TH} text-right`}>Objectif</th>
                  <th className={`${TH} text-right`}>Base fixe</th>
                  <th className={`${TH} text-right`}>Comm. vie</th>
                  <th className={`${TH} text-right`}>Comm. IARD</th>
                  <th className={`${TH} text-right`}>Net à payer</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => {
                  const target = targetOf(snapshot.targets, l.commercialId);
                  return (
                    <tr key={l.commercialId}>
                      <td className={`${TD} font-medium`}>{l.commercial.name}</td>
                      <td className={`${TD} text-right`}>{fcfa(l.production)}</td>
                      <td className={`${TD} text-right`}>
                        {fcfa(target)}
                        <span className="ml-1 text-xs text-neutral-500">
                          ({target > 0 ? Math.round((l.production / target) * 100) : 0} %)
                        </span>
                      </td>
                      <td className={`${TD} text-right`}>{fcfa(l.baseFixe + l.primePerformance)}</td>
                      <td className={`${TD} text-right`}>{fcfa(l.commissionAcquisitionTotale)}</td>
                      <td className={`${TD} text-right`}>{fcfa(l.commissionPolices)}</td>
                      <td className={`${TD} text-right font-semibold`}>{fcfa(l.total)}</td>
                    </tr>
                  );
                })}
                <tr className="bg-neutral-100 font-bold">
                  <td className="px-2 py-2">TOTAL</td>
                  <td className="px-2 py-2 text-right">{fcfa(sum((l) => l.production))}</td>
                  <td className="px-2 py-2" />
                  <td className="px-2 py-2 text-right">
                    {fcfa(sum((l) => l.baseFixe + l.primePerformance))}
                  </td>
                  <td className="px-2 py-2 text-right">
                    {fcfa(sum((l) => l.commissionAcquisitionTotale))}
                  </td>
                  <td className="px-2 py-2 text-right">{fcfa(sum((l) => l.commissionPolices))}</td>
                  <td className="px-2 py-2 text-right">{fcfa(totalPay)}</td>
                </tr>
              </tbody>
            </table>
            <p className="mt-2 text-xs text-neutral-500">
              Montants en FCFA. Base fixe : {fcfa(snapshot.plan.baseFixe)} FCFA par commercial.
              Rétrocession : {formatRate(snapshot.plan.tauxRetrocession)} de la commission
              perçue par le cabinet. Vie / retraite : commission sur chaque versement des trois
              premiers mois du contrat. IARD : commission une seule fois, le mois de la date
              d&apos;effet, sur la prime nette.
            </p>
          </section>

          <section className="avoid-break mt-8 grid grid-cols-3 gap-6">
            {["Préparé par la gestion", "Validé par la Direction", "Payé par la comptabilité"].map(
              (label) => (
                <div key={label} className="space-y-10 border border-neutral-300 p-3">
                  <p className="text-xs font-semibold uppercase">{label}</p>
                  <div className="space-y-1 text-xs text-neutral-500">
                    <p>Nom : ______________________</p>
                    <p>Date : ______________________</p>
                    <p>Signature :</p>
                  </div>
                </div>
              ),
            )}
          </section>

          <section className="page-break mt-10">
            <h2 className="mb-1 text-sm font-bold uppercase">2. Détail par commercial</h2>
            {lines.map((l) => (
              <div key={l.commercialId} className="avoid-break mt-6">
                <p className="mb-1 flex justify-between border-b border-neutral-800 pb-1 font-semibold">
                  <span>{l.commercial.name}</span>
                  <span>{fcfa(l.total)} FCFA</span>
                </p>
                {l.contrats.some((c) => c.eligible) && (
                  <table className="mb-2 w-full text-xs">
                    <thead>
                      <tr className="text-left text-neutral-500">
                        <th className="px-2 py-1">Vie / retraite — client</th>
                        <th className="px-2 py-1 text-right">Base</th>
                        <th className="px-2 py-1 text-right">Taux cabinet × commercial</th>
                        <th className="px-2 py-1 text-right">Commission</th>
                      </tr>
                    </thead>
                    <tbody>
                      {l.contrats
                        .filter((c) => c.eligible)
                        .map((c) => (
                          <tr key={c.contratId}>
                            <td className={TD}>{contractName.get(c.contratId) ?? "Contrat"}</td>
                            <td className={`${TD} text-right`}>{fcfa(c.assiette)}</td>
                            <td className={`${TD} text-right`}>{formatRateSplit(c.tauxCabinet, c.retrocession)}</td>
                            <td className={`${TD} text-right`}>{fcfa(c.commissionAcquisition)}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                )}
                {l.polices.length > 0 && (
                  <table className="mb-2 w-full text-xs">
                    <thead>
                      <tr className="text-left text-neutral-500">
                        <th className="px-2 py-1">IARD — assuré</th>
                        <th className="px-2 py-1">Produit</th>
                        <th className="px-2 py-1 text-right">Comm. cabinet</th>
                        <th className="px-2 py-1 text-right">Part commercial</th>
                      </tr>
                    </thead>
                    <tbody>
                      {l.polices.map((p) => {
                        const policy = policyById.get(p.policyId);
                        return (
                          <tr key={p.policyId}>
                            <td className={TD}>{policy?.clientName ?? "Police"}</td>
                            <td className={TD}>
                              {policy ? (productLabel.get(policy.produitId) ?? "—") : "—"}
                            </td>
                            <td className={`${TD} text-right`}>{fcfa(p.commissionCabinet)}</td>
                            <td className={`${TD} text-right`}>
                              {fcfa(p.commissionCommercial)}{" "}
                              <span className="text-neutral-500">({formatRate(p.retrocession)})</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
                {!l.contrats.some((c) => c.eligible) && l.polices.length === 0 && (
                  <p className="px-2 text-xs text-neutral-500">
                    Aucune commission ce mois : base fixe uniquement.
                  </p>
                )}
              </div>
            ))}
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
