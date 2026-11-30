"use client";

import { useEffect, useMemo, useReducer, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Banknote, CalendarClock, Loader2, Target, Users } from "lucide-react";
import { useMockUser } from "@/lib/mock-auth";
import type { Task } from "@/lib/types";
import { canManageTeam } from "@/lib/access";
import { canSetObjectives } from "@/lib/permissions";
import { CURRENT_PERIOD, recentPeriods } from "@/lib/data/performance";
import { fetchUsers, type UserWithManager } from "@/lib/data/users";
import { fetchProspects, type ProspectListItem } from "@/lib/data/prospects";
import { fetchTasks, type TaskWithRefs } from "@/lib/data/tasks";
import { fetchCommercialHistory, type MonthResult } from "@/lib/data/team";
import { PACE_LABELS, daysInMonthOf, elapsedDays, paceOf } from "@/lib/payroll/objectives";
import { STAGES, STAGE_LABELS, ROLE_LABELS, TASK_TYPE_LABELS } from "@/lib/constants";
import { isOverdue, relativeDate } from "@/lib/date";
import { formatFCFACompact, formatNumber } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { Forbidden } from "@/components/shared/forbidden";
import { StageBadge } from "@/components/shared/stage-badge";
import { ContactActions } from "@/components/shared/contact-actions";
import { UserAvatar } from "@/components/shared/user-avatar";
import { StatCard } from "@/components/dashboard/stat-card";
import { HistoryChart } from "@/components/team/history-chart";
import { SetObjectiveDialog } from "@/components/performance/set-objective-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface Loaded {
  member: UserWithManager | null;
  history: MonthResult[];
  prospects: ProspectListItem[];
  tasks: TaskWithRefs[];
}

const isOpen = (task: Task) => task.status === "pending";

export default function TeamMemberPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useMockUser();
  const allowed = canManageTeam(user);
  const [version, reload] = useReducer((x: number) => x + 1, 0);
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [objectiveOpen, setObjectiveOpen] = useState(false);

  useEffect(() => {
    if (!allowed) return;
    let active = true;
    // Oldest month first, the current one last.
    const periods = recentPeriods(6).reverse();
    Promise.all([
      fetchUsers(user),
      fetchCommercialHistory(user, id, periods),
      fetchProspects(),
      fetchTasks(),
    ])
      .then(([users, history, prospects, tasks]) => {
        if (!active) return;
        setData({
          member: users.find((u) => u.id === id) ?? null,
          history,
          prospects: prospects.filter((p) => p.assignedTo === id),
          tasks: tasks.filter((t) => t.assignedTo === id),
        });
        setFailed(false);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [allowed, id, user, version]);

  const stats = useMemo(() => {
    if (!data) return null;
    const month = data.history[data.history.length - 1];
    const open = data.tasks.filter(isOpen);
    return {
      month,
      pace: paceOf(
        month.production,
        month.target,
        elapsedDays(CURRENT_PERIOD, new Date()),
        daysInMonthOf(CURRENT_PERIOD),
      ),
      activeProspects: data.prospects.filter((p) => p.stage !== "won" && p.stage !== "lost").length,
      open,
      overdue: open.filter((t) => isOverdue(t.dueDate)).length,
      byStage: STAGES.map((s) => ({
        stage: s,
        count: data.prospects.filter((p) => p.stage === s).length,
      })),
    };
  }, [data]);

  if (!allowed) {
    return <Forbidden message="La fiche d'un commercial est réservée aux managers et à la direction." />;
  }
  if (failed) {
    return (
      <p className="rounded-md border border-sirius-danger/40 bg-sirius-danger/10 p-3 text-sm text-sirius-danger">
        Impossible de charger cette fiche.
      </p>
    );
  }
  if (!data || !stats) {
    return (
      <div className="flex items-center justify-center py-24 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  const { member } = data;
  if (!member) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Ce membre est introuvable ou ne fait pas partie de votre équipe.
        </p>
        <Button asChild variant="outline" size="sm">
          <Link href="/users">
            <ArrowLeft className="h-4 w-4" />
            Retour à l&apos;équipe
          </Link>
        </Button>
      </div>
    );
  }

  const isCommercial = member.role === "commercial";
  const { month } = stats;
  const pct = month.target > 0 ? Math.round((month.production / month.target) * 100) : 0;
  const recentProspects = [...data.prospects]
    .sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt))
    .slice(0, 8);
  const nextTasks = [...stats.open]
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 8);

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/users">
          <ArrowLeft className="h-4 w-4" />
          Équipe
        </Link>
      </Button>

      <PageHeader
        title={member.name}
        description={`${ROLE_LABELS[member.role]}${member.agency ? ` · ${member.agency}` : ""}${member.managerName ? ` · manager : ${member.managerName}` : ""}`}
        actions={
          isCommercial && (
            <>
              <Button asChild variant="outline" size="sm">
                <Link href="/payroll">
                  <Banknote className="h-4 w-4" />
                  Voir la paie
                </Link>
              </Button>
              {canSetObjectives(user.role) && (
                <Button size="sm" onClick={() => setObjectiveOpen(true)}>
                  <Target className="h-4 w-4" />
                  Fixer l&apos;objectif
                </Button>
              )}
            </>
          )
        }
      />

      <Card>
        <CardContent className="flex flex-wrap items-center gap-x-8 gap-y-3 p-5 text-sm">
          <div className="flex items-center gap-3">
            <UserAvatar name={member.name} role={member.role} className="h-10 w-10" />
            <Badge variant={member.active ? "success" : "muted"}>
              {member.active ? "Actif" : "Inactif"}
            </Badge>
          </div>
          <div className="flex items-center gap-1">
            <span>{member.phone || "Pas de téléphone"}</span>
            <ContactActions phone={member.phone || null} />
          </div>
          <span className="break-all text-muted-foreground">{member.email}</span>
          <span className="text-muted-foreground">
            Dernière connexion :{" "}
            {member.lastLoginAt ? relativeDate(member.lastLoginAt) : "jamais"}
          </span>
        </CardContent>
      </Card>

      {isCommercial && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard
              label="Production du mois"
              value={formatFCFACompact(month.production)}
              icon={Target}
              tone="teal"
              hint={`${pct} % de ${formatFCFACompact(month.target)} · ${PACE_LABELS[stats.pace]}`}
            />
            <StatCard
              label="Paie du mois"
              value={formatFCFACompact(month.pay)}
              icon={Banknote}
              tone="gold"
              hint="Base fixe et commissions"
            />
            <StatCard
              label="Prospects actifs"
              value={String(stats.activeProspects)}
              icon={Users}
              tone="success"
              hint={`${data.prospects.length} au total`}
            />
            <StatCard
              label="Tâches en retard"
              value={String(stats.overdue)}
              icon={CalendarClock}
              tone={stats.overdue > 0 ? "danger" : "success"}
              hint={`${stats.open.length} à faire`}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Production sur 6 mois</CardTitle>
            </CardHeader>
            <CardContent>
              <HistoryChart data={data.history} />
              {data.history.some((m) => !m.priced) && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Certains mois n&apos;ont pas pu être calculés (convention de commission manquante).
                </p>
              )}
            </CardContent>
          </Card>

          <div className="flex flex-wrap gap-2">
            {stats.byStage.map(({ stage, count }) => (
              <Badge key={stage} variant="outline" className="gap-1.5 px-3 py-1">
                {STAGE_LABELS[stage]}
                <span className="font-semibold">{count}</span>
              </Badge>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Prospects récents</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {recentProspects.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucun prospect.</p>
                ) : (
                  recentProspects.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-3 text-sm">
                      <div className="min-w-0">
                        <Link href={`/prospects/${p.id}`} className="font-medium hover:underline">
                          {p.name}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {formatNumber(p.estimatedPremium)} FCFA · {relativeDate(p.lastActivityAt)}
                        </p>
                      </div>
                      <StageBadge stage={p.stage} />
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Tâches à faire</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {nextTasks.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucune tâche en cours.</p>
                ) : (
                  nextTasks.map((t) => (
                    <div key={t.id} className="flex items-center justify-between gap-3 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium">{t.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {TASK_TYPE_LABELS[t.type]}
                          {t.prospectName ? ` · ${t.prospectName}` : ""}
                        </p>
                      </div>
                      <Badge variant={isOverdue(t.dueDate) ? "danger" : "outline"}>
                        {relativeDate(t.dueDate)}
                      </Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {isCommercial && canSetObjectives(user.role) && (
        <SetObjectiveDialog
          target={objectiveOpen ? member : null}
          period={CURRENT_PERIOD}
          setBy={user.id}
          onOpenChange={setObjectiveOpen}
          onSaved={reload}
        />
      )}
    </div>
  );
}
