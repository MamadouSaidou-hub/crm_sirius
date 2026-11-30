"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, HandCoins, ShieldCheck, Users } from "lucide-react";
import type { User } from "@/lib/types";
import { fetchPortfolio, type PortfolioSnapshot } from "@/lib/data/portfolio";
import { RENEWAL_WINDOW_DAYS } from "@/lib/data/clients";
import { todayIso } from "@/lib/portfolio";
import { formatFCFACompact } from "@/lib/utils";
import { StatCard } from "@/components/dashboard/stat-card";
import { PoliciesList } from "@/components/portfolio/policies-list";
import { Button } from "@/components/ui/button";

/** Global view of the cabinet's portfolio: clients, running policies, renewals. */
export function PortfolioSection({ user }: { user: User }) {
  const [snapshot, setSnapshot] = useState<PortfolioSnapshot | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    fetchPortfolio(user)
      .then((data) => {
        if (active) setSnapshot(data);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [user]);

  if (failed) {
    return (
      <p className="rounded-md border border-border p-3 text-sm text-muted-foreground">
        Le portefeuille du cabinet n&apos;est pas disponible (vérifiez que les
        scripts 14 et 15 sont exécutés).
      </p>
    );
  }
  if (!snapshot) return null;

  const today = todayIso();

  return (
    <section className="space-y-4">
      <div>
        <h2 className="font-heading text-lg font-semibold uppercase tracking-tight">
          Portefeuille du cabinet
        </h2>
        <p className="text-sm text-muted-foreground">
          Clients, polices en cours et renouvellements à venir, toutes affaires
          confondues.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/clients" className="block">
          <StatCard
            label="Clients"
            value={snapshot.clients.toLocaleString("fr-FR")}
            icon={Users}
            tone="teal"
            hint="Voir tous les clients"
          />
        </Link>
        <Link href="/policies?status=active" className="block">
          <StatCard
            label="Polices en cours"
            value={snapshot.inForce.toLocaleString("fr-FR")}
            icon={ShieldCheck}
            tone="success"
            hint="Date de fin non dépassée"
          />
        </Link>
        <Link href="/policies?status=expiring" className="block">
          <StatCard
            label="À renouveler"
            value={snapshot.expiringCount.toLocaleString("fr-FR")}
            icon={CalendarClock}
            tone={snapshot.expiringCount > 0 ? "gold" : "success"}
            hint={`Échéance dans ${RENEWAL_WINDOW_DAYS} jours`}
          />
        </Link>
        <Link href="/policies?origin=cabinet" className="block">
          <StatCard
            label="Commission clients du cabinet"
            value={formatFCFACompact(snapshot.ownMonth.commission)}
            icon={HandCoins}
            tone="gold"
            hint={`${snapshot.ownMonth.count} police${snapshot.ownMonth.count > 1 ? "s" : ""} ce mois, sans commercial`}
          />
        </Link>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            À renouveler dans {RENEWAL_WINDOW_DAYS} jours
          </h3>
          <Button asChild variant="ghost" size="sm">
            <Link href="/policies?status=expiring">Tout voir</Link>
          </Button>
        </div>
        {snapshot.expiring.length === 0 ? (
          <p className="rounded-lg border border-border p-5 text-center text-sm text-muted-foreground">
            Aucune police n&apos;arrive à échéance dans les {RENEWAL_WINDOW_DAYS} prochains jours.
          </p>
        ) : (
          <PoliciesList policies={snapshot.expiring} today={today} showFinancials={false} />
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Dernières polices
          </h3>
          <Button asChild variant="ghost" size="sm">
            <Link href="/policies">Toutes les polices</Link>
          </Button>
        </div>
        {snapshot.recent.length === 0 ? (
          <p className="rounded-lg border border-border p-5 text-center text-sm text-muted-foreground">
            Aucune police enregistrée pour le moment.
          </p>
        ) : (
          <PoliciesList policies={snapshot.recent} today={today} />
        )}
      </div>
    </section>
  );
}
