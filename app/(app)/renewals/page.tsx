"use client";

import { useEffect, useMemo, useReducer, useState } from "react";
import { CalendarClock, Loader2 } from "lucide-react";
import { useMockUser } from "@/lib/mock-auth";
import { useNavCounters } from "@/lib/nav-counters";
import {
  ACTIVE_RENEWAL_STATUSES,
  RENEWAL_STATUS_LABELS,
  fetchRenewalPipeline,
  type RenewalRow,
  type RenewalStatus,
  type RenewalWindow,
} from "@/lib/data/renewals";
import { fetchAssignableCommercials } from "@/lib/data/profiles";
import {
  fetchPayrollProducts,
  type PayrollProduct,
} from "@/lib/data/payroll";
import {
  fetchCommissionAgreements,
  fetchRemunerationPlans,
} from "@/lib/data/commissions";
import type {
  CommissionAgreement,
  RemunerationPlanEntry,
} from "@/lib/payroll/rates";
import type { User } from "@/lib/types";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { RenewalCard } from "@/components/renewals/renewal-card";
import {
  PolicyDialog,
  type PolicyPrefill,
} from "@/components/payroll/policy-dialog";

const WINDOW_OPTIONS: { value: RenewalWindow; label: string }[] = [
  { value: 7, label: "7 jours" },
  { value: 30, label: "30 jours" },
  { value: 60, label: "60 jours" },
];

export default function RenewalsPage() {
  const { user } = useMockUser();
  const { refresh: refreshCounters } = useNavCounters();
  const [windowDays, setWindowDays] = useState<RenewalWindow>(30);
  const [commercialId, setCommercialId] = useState<string | null>(null);
  const [includeClosed, setIncludeClosed] = useState(false);
  const [rows, setRows] = useState<RenewalRow[] | null>(null);
  const [commercials, setCommercials] = useState<User[]>([]);
  const [version, bump] = useReducer((x: number) => x + 1, 0);

  // Policy-dialog state: loaded once (lazily) the first time the user opens it.
  const [products, setProducts] = useState<PayrollProduct[]>([]);
  const [agreements, setAgreements] = useState<CommissionAgreement[]>([]);
  const [plans, setPlans] = useState<RemunerationPlanEntry[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [renewingFrom, setRenewingFrom] = useState<RenewalRow | null>(null);

  useEffect(() => {
    fetchAssignableCommercials(user)
      .then(setCommercials)
      .catch(() => setCommercials([]));
  }, [user]);

  useEffect(() => {
    let active = true;
    setRows(null);
    fetchRenewalPipeline({ windowDays, commercialId, includeClosed })
      .then((rs) => active && setRows(rs))
      .catch(() => active && setRows([]));
    return () => {
      active = false;
    };
  }, [windowDays, commercialId, includeClosed, version]);

  // Called by RenewalCard: load the policy-dialog's reference data the first
  // time, then open the dialog pre-filled with the previous policy.
  const onRenew = async (row: RenewalRow) => {
    if (products.length === 0 || agreements.length === 0 || plans.length === 0) {
      try {
        const [p, a, pl] = await Promise.all([
          fetchPayrollProducts(),
          fetchCommissionAgreements(),
          fetchRemunerationPlans(),
        ]);
        setProducts(p);
        setAgreements(a);
        setPlans(pl);
      } catch {
        /* the dialog will show its own error if it can't price */
      }
    }
    setRenewingFrom(row);
    setDialogOpen(true);
  };

  const prefill: PolicyPrefill | null = useMemo(() => {
    if (!renewingFrom) return null;
    return {
      commercialId: renewingFrom.commercialId,
      productId: renewingFrom.produitId,
      clientName: renewingFrom.clientName,
      reference: renewingFrom.reference,
      effectiveDate: renewingFrom.dateEffet,
      expiryDate: renewingFrom.dateExpiration,
      primeNette: renewingFrom.primeNette,
      fga: renewingFrom.fga,
      taxes: renewingFrom.taxes,
      accessories: renewingFrom.accessoires,
      primeTtc: renewingFrom.primeTtc,
    };
  }, [renewingFrom]);

  const onRenewed = () => {
    bump();
    refreshCounters();
  };

  const grouped = useMemo(() => {
    const groups: Record<RenewalStatus | "nouveau", RenewalRow[]> = {
      nouveau: [],
      a_relancer: [],
      contacte: [],
      sans_reponse: [],
      renouvele: [],
      perdu: [],
    };
    for (const r of rows ?? []) {
      if (r.renewalStatus === null) groups.nouveau.push(r);
      else groups[r.renewalStatus].push(r);
    }
    return groups;
  }, [rows]);

  const canFilterByCommercial = commercials.length > 1;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Renouvellements"
        description="Pipeline de relance : contactez, notez et suivez chaque police qui arrive à échéance."
      />

      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-card p-3">
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Fenêtre</Label>
          <Select
            value={String(windowDays)}
            onValueChange={(v) => setWindowDays(Number(v) as RenewalWindow)}
          >
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {WINDOW_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={String(o.value)}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {canFilterByCommercial && (
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Commercial</Label>
            <Select
              value={commercialId ?? "all"}
              onValueChange={(v) => setCommercialId(v === "all" ? null : v)}
            >
              <SelectTrigger className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous</SelectItem>
                {commercials.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="flex items-center gap-2 pb-1">
          <Switch
            id="include-closed"
            checked={includeClosed}
            onCheckedChange={setIncludeClosed}
          />
          <Label htmlFor="include-closed" className="text-sm">
            Afficher aussi renouvelées et perdues
          </Label>
        </div>
      </div>

      {rows === null ? (
        <div className="flex items-center justify-center gap-2 rounded-lg border border-border bg-card py-16 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Chargement des renouvellements…
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="Aucune police à relancer"
          description={`Aucune police n'arrive à échéance dans les ${windowDays} prochains jours.`}
        />
      ) : (
        <div className="space-y-6">
          <Section
            title="Nouvelles échéances"
            subtitle="Non encore prises en charge"
            rows={grouped.nouveau}
            onChanged={onRenewed}
            onRenew={onRenew}
          />
          {ACTIVE_RENEWAL_STATUSES.map((status) => (
            <Section
              key={status}
              title={RENEWAL_STATUS_LABELS[status]}
              rows={grouped[status]}
              onChanged={onRenewed}
              onRenew={onRenew}
            />
          ))}
          {includeClosed && (
            <>
              <Section
                title={RENEWAL_STATUS_LABELS.renouvele}
                rows={grouped.renouvele}
                onChanged={onRenewed}
              />
              <Section
                title={RENEWAL_STATUS_LABELS.perdu}
                rows={grouped.perdu}
                onChanged={onRenewed}
                onRenew={onRenew}
              />
            </>
          )}
        </div>
      )}

      <PolicyDialog
        commercials={commercials}
        products={products.filter((p) => p.commissionMode === "per_policy")}
        agreements={agreements}
        plans={plans}
        userId={user.id}
        open={dialogOpen}
        onOpenChange={(o) => {
          setDialogOpen(o);
          if (!o) setRenewingFrom(null);
        }}
        prefill={prefill}
        markRenewedId={renewingFrom?.id ?? null}
        title="Renouveler la police"
        onCreated={onRenewed}
      />
    </div>
  );
}

function Section({
  title,
  subtitle,
  rows,
  onChanged,
  onRenew,
}: {
  title: string;
  subtitle?: string;
  rows: RenewalRow[];
  onChanged: () => void;
  onRenew?: (row: RenewalRow) => void;
}) {
  if (rows.length === 0) return null;
  return (
    <section className="space-y-3">
      <div className="flex items-baseline gap-2">
        <h2 className="font-heading text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {title}
        </h2>
        <span className="text-xs text-muted-foreground">({rows.length})</span>
        {subtitle && (
          <span className="text-xs text-muted-foreground">· {subtitle}</span>
        )}
      </div>
      <div className="space-y-3">
        {rows.map((row) => (
          <RenewalCard
            key={row.id}
            row={row}
            onChanged={onChanged}
            onRenew={onRenew}
          />
        ))}
      </div>
    </section>
  );
}
