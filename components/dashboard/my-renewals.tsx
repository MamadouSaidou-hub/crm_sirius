"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock } from "lucide-react";
import {
  RENEWAL_STATUS_LABELS,
  fetchMyExpiringPolicies,
  type RenewalRow,
} from "@/lib/data/renewals";
import { RENEWAL_WINDOW_DAYS } from "@/lib/data/clients";
import { todayIso } from "@/lib/portfolio";
import { fullDate } from "@/lib/date";
import { ExpiryBadge } from "@/components/shared/expiry-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

/** IARD renewals a commercial has coming up in the next 30 days. */
export function MyRenewals({ commercialId }: { commercialId: string }) {
  const [policies, setPolicies] = useState<RenewalRow[] | null>(null);

  useEffect(() => {
    let active = true;
    fetchMyExpiringPolicies(commercialId)
      .then((rows) => active && setPolicies(rows))
      .catch(() => active && setPolicies([]));
    return () => {
      active = false;
    };
  }, [commercialId]);

  if (policies === null || policies.length === 0) return null;
  const today = todayIso();

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
        <CardTitle className="flex items-center gap-2">
          <CalendarClock className="h-5 w-5 text-sirius-gold" />
          Mes renouvellements ({RENEWAL_WINDOW_DAYS} prochains jours)
        </CardTitle>
        <Button asChild variant="ghost" size="sm">
          <Link href="/renewals">Tout voir</Link>
        </Button>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-border">
          {policies.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="truncate font-medium">{p.clientName}</p>
                  {p.renewalStatus && (
                    <Badge variant="muted">
                      {RENEWAL_STATUS_LABELS[p.renewalStatus]}
                    </Badge>
                  )}
                </div>
                {p.reference && (
                  <p className="text-xs text-muted-foreground">{p.reference}</p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <span className="text-xs text-muted-foreground">
                  {fullDate(`${p.dateExpiration}T12:00:00`)}
                </span>
                <ExpiryBadge expiry={p.dateExpiration} today={today} />
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
