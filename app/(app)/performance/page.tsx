"use client";

import { useState } from "react";
import { useMockUser } from "@/lib/mock-auth";
import { CURRENT_PERIOD } from "@/lib/data/performance";
import { canSetObjectives, isAdminLevel } from "@/lib/permissions";
import { PageHeader } from "@/components/shared/page-header";
import { PeriodSelector } from "@/components/performance/period-selector";
import { CommercialPerformance } from "@/components/performance/commercial-performance";
import { TeamSection } from "@/components/dashboard/team-section";
import { ManagerObjectiveSection } from "@/components/performance/manager-objective-section";

export default function PerformancePage() {
  const { user } = useMockUser();
  const [period, setPeriod] = useState(CURRENT_PERIOD);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Objectifs & performance"
        description="Production du mois contre objectif, pour la vie et l'IARD"
        actions={<PeriodSelector value={period} onChange={setPeriod} />}
      />

      {user.role === "commercial" && (
        <CommercialPerformance user={user} period={period} />
      )}
      {(isAdminLevel(user.role) || user.role === "manager") && (
        <ManagerObjectiveSection user={user} period={period} />
      )}
      {canSetObjectives(user.role) && <TeamSection user={user} period={period} />}
      {user.role === "gestionnaire" && (
        <p className="rounded-md border border-border p-4 text-sm text-muted-foreground">
          Le suivi de l&apos;objectif de production de chaque commercial se
          trouve dans la page Paie.
        </p>
      )}
    </div>
  );
}
