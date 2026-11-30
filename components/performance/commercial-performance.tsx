"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import type { User } from "@/lib/types";
import { fetchPayrollSnapshot, type PayrollLine } from "@/lib/data/payroll";
import {
  PACE_LABELS,
  daysInMonthOf,
  elapsedDays,
  paceOf,
  targetOf,
  type Pace,
} from "@/lib/payroll/objectives";
import { formatFCFA } from "@/lib/utils";
import { ObjectiveProgress } from "@/components/performance/objective-progress";
import { PartnerPortalsCard } from "@/components/performance/partner-portals-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const PACE_VARIANT: Record<Pace, "success" | "teal" | "outline" | "danger"> = {
  reached: "success",
  ahead: "teal",
  on_track: "outline",
  late: "danger",
};

interface CommercialPerformanceProps {
  user: User;
  period: string;
}

/**
 * A commercial's month: production (life and IARD, as the payroll counts it)
 * against their objective, how they are pacing, and what they earn.
 */
export function CommercialPerformance({ user, period }: CommercialPerformanceProps) {
  const [data, setData] = useState<{ line: PayrollLine | null; target: number } | null>(
    null,
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    fetchPayrollSnapshot(user, period)
      .then((snapshot) => {
        if (!active) return;
        const line = snapshot.lines[0] ?? null;
        setData({
          line,
          target: targetOf(snapshot.targets, line?.commercialId ?? user.id),
        });
        setFailed(false);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [user, period]);

  if (failed) {
    return (
      <p className="rounded-md border border-border p-3 text-sm text-muted-foreground">
        Vos résultats ne sont pas disponibles pour le moment.
      </p>
    );
  }
  if (!data) {
    return (
      <div className="flex items-center justify-center py-16 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  const production = data.line?.production ?? 0;
  const pace = paceOf(
    production,
    data.target,
    elapsedDays(period, new Date()),
    daysInMonthOf(period),
  );
  const remaining = Math.max(0, data.target - production);

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <ObjectiveProgress
          title="Mon objectif du mois"
          target={data.target}
          realized={production}
        />
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <Badge variant={PACE_VARIANT[pace]}>{PACE_LABELS[pace]}</Badge>
          <span className="text-muted-foreground">
            {remaining === 0
              ? "Objectif atteint ce mois-ci."
              : `Il vous reste ${formatFCFA(remaining)} à produire.`}
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          La production compte vos versements vie et les primes TTC de vos polices IARD du mois.
        </p>
      </div>

      {data.line && (
        <Card>
          <CardHeader>
            <CardTitle>Ce que vous gagnez ce mois-ci</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label="Base fixe" value={data.line.baseFixe} />
            {data.line.primePerformance > 0 && (
              <Row label="Prime de performance" value={data.line.primePerformance} />
            )}
            <Row label="Commissions vie / retraite" value={data.line.commissionAcquisitionTotale} />
            <Row label="Commissions IARD" value={data.line.commissionPolices} />
            <div className="flex items-center justify-between border-t border-border pt-2 text-base font-semibold">
              <span>Total</span>
              <span className="text-sirius-gold">{formatFCFA(data.line.total)}</span>
            </div>
            <Button asChild variant="outline" size="sm" className="mt-2">
              <Link href="/payroll">Voir le détail de ma paie</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <PartnerPortalsCard />
    </div>
  );
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span>{formatFCFA(value)}</span>
    </div>
  );
}
