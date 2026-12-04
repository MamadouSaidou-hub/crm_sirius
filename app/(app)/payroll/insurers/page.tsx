"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  HandCoins,
  Pencil,
} from "lucide-react";
import { toast } from "sonner";
import { useMockUser } from "@/lib/mock-auth";
import { seesAllPayroll } from "@/lib/permissions";
import {
  fetchPayrollSnapshot,
  type PayrollSnapshot,
} from "@/lib/data/payroll";
import { fetchInsurers } from "@/lib/data/insurers";
import type { Insurer } from "@/lib/types";
import {
  fetchInsurerPayments,
  saveInsurerPayment,
  type InsurerPayment,
} from "@/lib/data/insurer-payments";
import {
  buildReconciliation,
  type ReconciliationReport,
} from "@/lib/payroll/insurer-reconciliation";
import { recentPeriods } from "@/lib/data/performance";
import { fullDate } from "@/lib/date";
import { formatFCFA, formatNumber } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { Forbidden } from "@/components/shared/forbidden";
import { PeriodSelector } from "@/components/performance/period-selector";
import { StatCard } from "@/components/dashboard/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/** The reconciliation is usually done for the month that just ended. */
const DEFAULT_PERIOD = recentPeriods(2)[1];

type DialogState =
  | null
  | {
      insurerId: string;
      insurerName: string;
      amount: string;
      receivedAt: string;
      note: string;
    };

export default function InsurerReconciliationPage() {
  const { user } = useMockUser();
  const allowed = seesAllPayroll(user.role);
  const [period, setPeriod] = useState(DEFAULT_PERIOD);
  const [snapshot, setSnapshot] = useState<PayrollSnapshot | null>(null);
  const [insurers, setInsurers] = useState<Insurer[]>([]);
  const [payments, setPayments] = useState<InsurerPayment[]>([]);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<DialogState>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!allowed) return;
    try {
      const [snap, inss, pays] = await Promise.all([
        fetchPayrollSnapshot(user, period),
        fetchInsurers(),
        fetchInsurerPayments(period),
      ]);
      setSnapshot(snap);
      setInsurers(inss);
      setPayments(pays);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [allowed, user, period]);

  useEffect(() => {
    let active = true;
    load().catch(() => {
      if (active) setFailed(true);
    });
    return () => {
      active = false;
    };
  }, [load]);

  const report: ReconciliationReport | null = useMemo(() => {
    if (!snapshot) return null;
    const productById = new Map(snapshot.products.map((p) => [p.id, p]));
    const contracts = new Map(
      snapshot.contracts.map((c) => {
        const product = productById.get(c.produitId);
        return [
          c.id,
          {
            insurerId: c.insurerId,
            clientName: c.clientName,
            productLabel: product?.label ?? "Produit",
          },
        ] as const;
      }),
    );
    const policies = new Map(
      snapshot.policies.map((p) => {
        const product = productById.get(p.produitId);
        return [
          p.id,
          {
            insurerId: product?.insurerId ?? "",
            clientName: p.clientName,
            productLabel: product?.label ?? "Produit",
            effectiveDate: p.dateEffet,
          },
        ] as const;
      }),
    );
    return buildReconciliation({
      lines: snapshot.lines.map((l) => ({
        commercialId: l.commercialId,
        commercialName: l.commercial.name,
        contrats: l.contrats,
        polices: l.polices,
      })),
      payments: payments.map((p) => ({
        insurerId: p.insurerId,
        amountReceived: p.amountReceived,
        receivedAt: p.receivedAt,
        note: p.note,
      })),
      contracts,
      policies,
      insurerName: new Map(insurers.map((i) => [i.id, i.shortName])),
    });
  }, [snapshot, payments, insurers]);

  if (!allowed) {
    return (
      <Forbidden message="Le contrôle des commissions est réservé à la direction et à la gestion." />
    );
  }

  const toggle = (insurerId: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(insurerId)) next.delete(insurerId);
      else next.add(insurerId);
      return next;
    });
  };

  const openDialog = (insurerId: string, insurerName: string) => {
    const existing = payments.find((p) => p.insurerId === insurerId);
    setDialog({
      insurerId,
      insurerName,
      amount: existing ? String(existing.amountReceived) : "",
      receivedAt: existing?.receivedAt ?? "",
      note: existing?.note ?? "",
    });
  };

  const closeDialog = () => setDialog(null);

  const submit = async () => {
    if (!dialog) return;
    const amount = Number(dialog.amount);
    if (!Number.isFinite(amount) || amount < 0) {
      toast.error("Montant invalide");
      return;
    }
    setSaving(true);
    try {
      await saveInsurerPayment({
        insurerId: dialog.insurerId,
        period,
        amountReceived: amount,
        receivedAt: dialog.receivedAt || null,
        note: dialog.note.trim() || null,
      });
      toast.success("Montant enregistré");
      closeDialog();
      await load();
    } catch {
      toast.error("Enregistrement impossible. Vérifiez vos droits.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/payroll">
          <ArrowLeft className="h-4 w-4" />
          Retour à la paie
        </Link>
      </Button>

      <PageHeader
        title="Commissions des compagnies"
        description="Ce que chaque compagnie doit au cabinet pour le mois, et ce qu'elle a réellement versé"
        actions={<PeriodSelector value={period} onChange={setPeriod} />}
      />

      {failed && (
        <p className="rounded-md border border-sirius-danger/40 bg-sirius-danger/10 p-3 text-sm text-sirius-danger">
          Impossible de charger le contrôle des commissions.
        </p>
      )}

      {!report ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Commission due"
              value={formatFCFA(report.totals.commissionDue)}
              icon={HandCoins}
              tone="teal"
              hint="Calculée par le CRM"
            />
            <StatCard
              label="Commission reçue"
              value={formatFCFA(report.totals.commissionReceived)}
              icon={Check}
              tone="success"
              hint={`${report.totals.matched} compagnie${report.totals.matched > 1 ? "s" : ""} au centime près`}
            />
            <StatCard
              label="Écart global"
              value={formatFCFA(Math.abs(report.totals.gap))}
              icon={AlertTriangle}
              tone={
                report.totals.gap > 1
                  ? "danger"
                  : report.totals.gap < -1
                    ? "gold"
                    : "success"
              }
              hint={
                report.totals.gap > 1
                  ? "Manque"
                  : report.totals.gap < -1
                    ? "Excédent"
                    : "Rien à relancer"
              }
            />
            <StatCard
              label="À saisir"
              value={String(report.totals.pending)}
              icon={Pencil}
              tone={report.totals.pending > 0 ? "gold" : "success"}
              hint="Compagnies sans montant reçu"
            />
          </div>

          {report.rows.length === 0 ? (
            <p className="rounded-lg border border-border p-8 text-center text-sm text-muted-foreground">
              Aucune commission due à une compagnie pour ce mois.
            </p>
          ) : (
            <div className="overflow-hidden rounded-lg border border-border">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="w-10 px-3 py-2" />
                    <th className="px-3 py-2 text-left">Compagnie</th>
                    <th className="px-3 py-2 text-right">Due</th>
                    <th className="px-3 py-2 text-right">Reçue</th>
                    <th className="px-3 py-2 text-right">Écart</th>
                    <th className="px-3 py-2 text-left">Statut</th>
                    <th className="px-3 py-2 text-right">Détail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {report.rows.map((row) => {
                    const open = expanded.has(row.insurerId);
                    return (
                      <Fragment key={row.insurerId}>
                        <tr className="hover:bg-muted/20">
                          <td className="px-3 py-2 align-top">
                            <button
                              type="button"
                              onClick={() => toggle(row.insurerId)}
                              aria-label={open ? "Masquer le détail" : "Afficher le détail"}
                              className="rounded-md p-1 text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                            >
                              {open ? (
                                <ChevronDown className="h-4 w-4" />
                              ) : (
                                <ChevronRight className="h-4 w-4" />
                              )}
                            </button>
                          </td>
                          <td className="px-3 py-2 align-top font-medium">
                            {row.insurerName}
                            <p className="text-xs font-normal text-muted-foreground">
                              {row.contracts.length} contrat{row.contracts.length > 1 ? "s" : ""} ·{" "}
                              {row.policies.length} police{row.policies.length > 1 ? "s" : ""}
                            </p>
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {formatNumber(row.commissionDue)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {row.commissionReceived === null ? (
                              <span className="text-muted-foreground">—</span>
                            ) : (
                              formatNumber(row.commissionReceived)
                            )}
                            {row.receivedAt && (
                              <p className="text-xs text-muted-foreground">
                                {fullDate(`${row.receivedAt}T12:00:00`)}
                              </p>
                            )}
                          </td>
                          <td
                            className={`px-3 py-2 text-right tabular-nums ${
                              Math.abs(row.gap) > 1
                                ? "font-semibold text-sirius-danger"
                                : ""
                            }`}
                          >
                            {row.commissionReceived === null
                              ? "—"
                              : row.gap > 0
                                ? `+${formatNumber(row.gap)}`
                                : row.gap < 0
                                  ? `−${formatNumber(Math.abs(row.gap))}`
                                  : "0"}
                          </td>
                          <td className="px-3 py-2">
                            {row.status === "matched" && (
                              <Badge variant="success">Au centime près</Badge>
                            )}
                            {row.status === "shortfall" && (
                              <Badge variant="danger">À relancer</Badge>
                            )}
                            {row.status === "excess" && (
                              <Badge variant="warning">Excédent</Badge>
                            )}
                            {row.status === "pending" && (
                              <Badge variant="muted">À saisir</Badge>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openDialog(row.insurerId, row.insurerName)}
                            >
                              <Pencil className="h-4 w-4" />
                              {row.commissionReceived === null ? "Saisir" : "Modifier"}
                            </Button>
                          </td>
                        </tr>
                        {open && (
                          <tr className="bg-muted/10">
                            <td />
                            <td colSpan={6} className="px-3 py-3">
                              {row.contracts.length === 0 && row.policies.length === 0 ? (
                                <p className="text-xs text-muted-foreground">
                                  Aucune production enregistrée pour cette compagnie ce mois.
                                </p>
                              ) : (
                                <div className="space-y-3">
                                  {row.policies.length > 0 && (
                                    <DetailTable
                                      title="Polices IARD"
                                      rows={row.policies.map((p) => ({
                                        left: p.clientName,
                                        middle: `${p.productLabel} · ${fullDate(`${p.effectiveDate}T12:00:00`)}`,
                                        commercial: p.commercialName,
                                        amount: p.commissionCabinet,
                                      }))}
                                    />
                                  )}
                                  {row.contracts.length > 0 && (
                                    <DetailTable
                                      title="Contrats vie / retraite"
                                      rows={row.contracts.map((c) => ({
                                        left: c.clientName,
                                        middle: c.productLabel,
                                        commercial: c.commercialName,
                                        amount: c.commissionCabinet,
                                      }))}
                                    />
                                  )}
                                  {row.note && (
                                    <p className="text-xs text-muted-foreground">
                                      Note : {row.note}
                                    </p>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                  <tr className="bg-muted/40 font-semibold">
                    <td />
                    <td className="px-3 py-2">TOTAL</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatNumber(report.totals.commissionDue)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatNumber(report.totals.commissionReceived)}
                    </td>
                    <td
                      className={`px-3 py-2 text-right tabular-nums ${
                        Math.abs(report.totals.gap) > 1 ? "text-sirius-danger" : ""
                      }`}
                    >
                      {report.totals.gap > 0
                        ? `+${formatNumber(report.totals.gap)}`
                        : report.totals.gap < 0
                          ? `−${formatNumber(Math.abs(report.totals.gap))}`
                          : "0"}
                    </td>
                    <td />
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {dialog && (
        <Dialog open onOpenChange={(open) => !open && closeDialog()}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>
                {dialog.insurerName} — {period}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="ip-amount">Montant reçu (FCFA) *</Label>
                <Input
                  id="ip-amount"
                  type="number"
                  min={0}
                  value={dialog.amount}
                  onChange={(e) =>
                    setDialog((d) => d && { ...d, amount: e.target.value })
                  }
                  autoFocus
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ip-date">Date de réception</Label>
                <Input
                  id="ip-date"
                  type="date"
                  value={dialog.receivedAt}
                  onChange={(e) =>
                    setDialog((d) => d && { ...d, receivedAt: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ip-note">Note</Label>
                <Input
                  id="ip-note"
                  value={dialog.note}
                  placeholder="Référence du virement, acompte, etc."
                  onChange={(e) =>
                    setDialog((d) => d && { ...d, note: e.target.value })
                  }
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="ghost" onClick={closeDialog}>
                Annuler
              </Button>
              <Button onClick={submit} disabled={saving}>
                Enregistrer
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

/** A small table of contracts or policies behind one insurer's figure. */
function DetailTable({
  title,
  rows,
}: {
  title: string;
  rows: Array<{ left: string; middle: string; commercial: string; amount: number }>;
}) {
  const total = rows.reduce((s, r) => s + r.amount, 0);
  return (
    <div>
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      <table className="w-full text-xs">
        <tbody className="divide-y divide-border/60">
          {rows.map((row, i) => (
            <tr key={i}>
              <td className="py-1.5 pr-2 font-medium">{row.left}</td>
              <td className="py-1.5 pr-2 text-muted-foreground">{row.middle}</td>
              <td className="py-1.5 pr-2 text-muted-foreground">{row.commercial}</td>
              <td className="py-1.5 pr-2 text-right tabular-nums">
                {formatNumber(row.amount)}
              </td>
            </tr>
          ))}
          <tr>
            <td colSpan={3} className="pt-1.5 text-right text-muted-foreground">
              Sous-total {title.toLowerCase()}
            </td>
            <td className="pt-1.5 text-right font-semibold tabular-nums">
              {formatNumber(total)}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
