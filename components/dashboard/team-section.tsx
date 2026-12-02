"use client";

import { useEffect, useReducer, useState } from "react";
import Link from "next/link";
import { Banknote, CircleAlert, Target, Trophy } from "lucide-react";
import type { User } from "@/lib/types";
import { canSetObjectives } from "@/lib/permissions";
import { fetchPayrollSnapshot, type PayrollLine } from "@/lib/data/payroll";
import {
  PACE_LABELS,
  daysInMonthOf,
  elapsedDays,
  paceOf,
  targetOf,
  type Pace,
  type Targets,
} from "@/lib/payroll/objectives";
import { monthName } from "@/lib/payroll/closing";
import { formatFCFACompact, formatNumber } from "@/lib/utils";
import { StatCard } from "@/components/dashboard/stat-card";
import { ObjectiveBar } from "@/components/payroll/objective-bar";
import { BulkObjectivesDialog } from "@/components/performance/bulk-objectives-dialog";
import { SetObjectiveDialog } from "@/components/performance/set-objective-dialog";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const PACE_VARIANT: Record<Pace, "success" | "teal" | "outline" | "danger"> = {
  reached: "success",
  ahead: "teal",
  on_track: "outline",
  late: "danger",
};

/** The most worrying first: late, then on track, ahead, reached. */
const PACE_ORDER: Record<Pace, number> = { late: 0, on_track: 1, ahead: 2, reached: 3 };

interface Row {
  line: PayrollLine;
  target: number;
  pace: Pace;
}

function buildRows(lines: PayrollLine[], targets: Targets, period: string): Row[] {
  const now = new Date();
  const elapsed = elapsedDays(period, now);
  const days = daysInMonthOf(period);
  return lines
    .map((line) => {
      const target = targetOf(targets, line.commercialId);
      return { line, target, pace: paceOf(line.production, target, elapsed, days) };
    })
    .sort(
      (a, b) =>
        PACE_ORDER[a.pace] - PACE_ORDER[b.pace] ||
        a.line.commercial.name.localeCompare(b.line.commercial.name),
    );
}

/**
 * "My team this month": production against objective with the pace, and what
 * each commercial earns (full transparency), with a button to set objectives.
 */
export function TeamSection({ user, period }: { user: User; period: string }) {
  const [snapshot, setSnapshot] = useState<{ lines: PayrollLine[]; targets: Targets } | null>(
    null,
  );
  const [failed, setFailed] = useState(false);
  const [version, reload] = useReducer((x: number) => x + 1, 0);
  const [objectiveTarget, setObjectiveTarget] = useState<User | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const canSet = canSetObjectives(user.role);

  useEffect(() => {
    let active = true;
    fetchPayrollSnapshot(user, period)
      .then((data) => {
        if (!active) return;
        setSnapshot({ lines: data.lines, targets: data.targets });
        setFailed(false);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [user, period, version]);

  if (failed) {
    return (
      <p className="rounded-md border border-border p-3 text-sm text-muted-foreground">
        La production de l&apos;équipe n&apos;est pas disponible pour le moment.
      </p>
    );
  }
  if (!snapshot) return null;

  const rows = buildRows(snapshot.lines, snapshot.targets, period);
  const production = rows.reduce((s, r) => s + r.line.production, 0);
  const teamTarget = rows.reduce((s, r) => s + r.target, 0);
  const teamPct = teamTarget > 0 ? Math.round((production / teamTarget) * 100) : 0;
  const reached = rows.filter((r) => r.pace === "reached").length;
  const late = rows.filter((r) => r.pace === "late").length;
  const pay = rows.reduce((s, r) => s + r.line.total, 0);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-heading text-lg font-semibold uppercase tracking-tight">
            Mon équipe — <span className="capitalize">{monthName(period)}</span>
          </h2>
          <p className="text-sm text-muted-foreground">
            Production (vie et IARD) contre objectif, et ce que gagne chaque commercial.
          </p>
        </div>
        <div className="flex gap-2">
          {canSet && rows.length > 0 && (
            <Button size="sm" onClick={() => setBulkOpen(true)}>
              <Target className="h-4 w-4" />
              Objectifs de l&apos;équipe
            </Button>
          )}
          <Button asChild variant="ghost" size="sm">
            <Link href="/payroll">Voir la paie détaillée</Link>
          </Button>
        </div>
      </div>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="space-y-2 p-6 text-sm text-muted-foreground">
            <p>Aucun commercial dans votre équipe pour le moment.</p>
            <Button asChild size="sm" variant="outline">
              <Link href="/users">Créer un commercial</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard
              label="Production de l'équipe"
              value={formatFCFACompact(production)}
              icon={Target}
              tone="teal"
              hint={`${teamPct} % de l'objectif (${formatFCFACompact(teamTarget)})`}
            />
            <StatCard
              label="Objectifs atteints"
              value={`${reached} / ${rows.length}`}
              icon={Trophy}
              tone={reached > 0 ? "success" : "gold"}
            />
            <StatCard
              label="En retard"
              value={String(late)}
              icon={CircleAlert}
              tone={late > 0 ? "danger" : "success"}
              hint="Sous le rythme attendu du mois"
            />
            <StatCard
              label="Paie de l'équipe"
              value={formatFCFACompact(pay)}
              icon={Banknote}
              tone="gold"
              hint="Base fixe et commissions"
            />
          </div>

          {/* Tablet and desktop: table */}
          <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Commercial</TableHead>
                  <TableHead className="text-right">Production</TableHead>
                  <TableHead>Objectif</TableHead>
                  <TableHead>Rythme</TableHead>
                  <TableHead className="text-right">Paie du mois</TableHead>
                  {canSet && <TableHead className="w-24" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map(({ line, target, pace }) => (
                  <TableRow key={line.commercialId}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <UserAvatar name={line.commercial.name} role="commercial" className="h-7 w-7" />
                        <Link href={`/users/${line.commercialId}`} className="font-medium hover:underline">
                          {line.commercial.name}
                        </Link>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">{formatNumber(line.production)}</TableCell>
                    <TableCell>
                      <ObjectiveBar production={line.production} target={target} />
                    </TableCell>
                    <TableCell>
                      <Badge variant={PACE_VARIANT[pace]}>{PACE_LABELS[pace]}</Badge>
                    </TableCell>
                    <TableCell className="text-right font-semibold">
                      {formatNumber(line.total)}
                    </TableCell>
                    {canSet && (
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setObjectiveTarget(line.commercial)}
                        >
                          Objectif
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Phone: one card per commercial */}
          <div className="space-y-3 md:hidden">
            {rows.map(({ line, target, pace }) => (
              <Card key={line.commercialId}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <UserAvatar name={line.commercial.name} role="commercial" className="h-8 w-8" />
                      <Link href={`/users/${line.commercialId}`} className="truncate font-medium hover:underline">
                        {line.commercial.name}
                      </Link>
                    </div>
                    <Badge variant={PACE_VARIANT[pace]}>{PACE_LABELS[pace]}</Badge>
                  </div>
                  <ObjectiveBar production={line.production} target={target} />
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Paie du mois</span>
                    <span className="font-semibold">{formatNumber(line.total)} FCFA</span>
                  </div>
                  {canSet && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full"
                      onClick={() => setObjectiveTarget(line.commercial)}
                    >
                      Fixer l&apos;objectif
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Objectif de 500 000 F par défaut, modifiable pour chaque commercial et
            chaque mois. Montants en FCFA.
          </p>
        </>
      )}

      {canSet && (
        <BulkObjectivesDialog
          open={bulkOpen}
          members={rows.map((r) => ({
            id: r.line.commercialId,
            name: r.line.commercial.name,
            target: r.target,
          }))}
          period={period}
          setBy={user.id}
          onOpenChange={setBulkOpen}
          onSaved={reload}
        />
      )}
      {canSet && (
        <SetObjectiveDialog
          target={objectiveTarget}
          period={period}
          setBy={user.id}
          onOpenChange={(open) => !open && setObjectiveTarget(null)}
          onSaved={reload}
        />
      )}
    </section>
  );
}
