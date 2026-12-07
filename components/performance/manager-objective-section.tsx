"use client";

import { useEffect, useReducer, useState } from "react";
import type { User } from "@/lib/types";
import { canSetManagerObjectives } from "@/lib/permissions";
import { fetchManagersInScope } from "@/lib/data/profiles";
import { fetchPayrollSnapshot, type PayrollLine } from "@/lib/data/payroll";
import {
  PACE_LABELS,
  daysInMonthOf,
  elapsedDays,
  paceOf,
  type Pace,
} from "@/lib/payroll/objectives";
import { monthName } from "@/lib/payroll/closing";
import { ObjectiveBar } from "@/components/payroll/objective-bar";
import { SetObjectiveDialog } from "@/components/performance/set-objective-dialog";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

const PACE_VARIANT: Record<Pace, "success" | "teal" | "outline" | "danger"> = {
  reached: "success",
  ahead: "teal",
  on_track: "outline",
  late: "danger",
};

interface ManagerRow {
  manager: User;
  /** Sum of their team's production for the period. */
  production: number;
  /** Objective set for the manager themselves; undefined = not set yet. */
  target: number | undefined;
}

/** Groups a flat list of commercial payroll lines by their manager. */
function productionByManager(lines: PayrollLine[]): Map<string, number> {
  const byManager = new Map<string, number>();
  for (const line of lines) {
    const managerId = line.commercial.managerId;
    if (!managerId) continue;
    byManager.set(managerId, (byManager.get(managerId) ?? 0) + line.production);
  }
  return byManager;
}

/**
 * A manager's own objective: unlike a commercial's, it has no default — the
 * direction sets it explicitly, since it depends on the size of their team.
 */
export function ManagerObjectiveSection({ user, period }: { user: User; period: string }) {
  const [rows, setRows] = useState<ManagerRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, reload] = useReducer((x: number) => x + 1, 0);
  const [objectiveTarget, setObjectiveTarget] = useState<User | null>(null);
  const canEdit = canSetManagerObjectives(user.role);

  useEffect(() => {
    let active = true;
    Promise.all([fetchManagersInScope(user), fetchPayrollSnapshot(user, period)])
      .then(([managers, snapshot]) => {
        if (!active) return;
        const byManager = productionByManager(snapshot.lines);
        setRows(
          managers.map((manager) => ({
            manager,
            production: byManager.get(manager.id) ?? 0,
            target: snapshot.targets[manager.id],
          })),
        );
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
        Les objectifs des managers ne sont pas disponibles pour le moment.
      </p>
    );
  }
  if (!rows || rows.length === 0) return null;

  const now = new Date();
  const elapsed = elapsedDays(period, now);
  const days = daysInMonthOf(period);

  return (
    <section className="space-y-4">
      <div>
        <h2 className="font-heading text-lg font-semibold uppercase tracking-tight">
          Objectif des managers — <span className="capitalize">{monthName(period)}</span>
        </h2>
        <p className="text-sm text-muted-foreground">
          Production de leur équipe contre l&apos;objectif qui leur est fixé.
        </p>
      </div>

      <div className="space-y-3">
        {rows.map(({ manager, production, target }) => {
          const pace = target && target > 0 ? paceOf(production, target, elapsed, days) : null;
          return (
            <Card key={manager.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div className="flex min-w-[160px] items-center gap-2">
                  <UserAvatar name={manager.name} role="manager" className="h-8 w-8" />
                  <span className="font-medium">{manager.name}</span>
                </div>
                {target && target > 0 ? (
                  <ObjectiveBar production={production} target={target} />
                ) : (
                  <span className="text-sm text-muted-foreground">Objectif non défini</span>
                )}
                {pace && <Badge variant={PACE_VARIANT[pace]}>{PACE_LABELS[pace]}</Badge>}
                {canEdit && (
                  <Button size="sm" variant="outline" onClick={() => setObjectiveTarget(manager)}>
                    Objectif
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {canEdit && (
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
