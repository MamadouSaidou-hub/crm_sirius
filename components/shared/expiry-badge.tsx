import { daysUntil } from "@/lib/portfolio";
import { Badge } from "@/components/ui/badge";

/**
 * How far a policy is from its end date: "Expirée", then red / orange / blue as
 * the renewal gets closer, green while it is comfortably running.
 */
export function ExpiryBadge({
  expiry,
  today,
}: {
  expiry: string | null;
  today: string;
}) {
  if (!expiry) return <span className="text-muted-foreground">—</span>;
  const days = daysUntil(expiry, today);

  if (days < 0) return <Badge variant="muted">Expirée</Badge>;
  if (days === 0) return <Badge variant="danger">Aujourd&apos;hui</Badge>;
  if (days <= 7) return <Badge variant="danger">dans {days} j</Badge>;
  if (days <= 15) return <Badge variant="warning">dans {days} j</Badge>;
  if (days <= 30) return <Badge variant="teal">dans {days} j</Badge>;
  return <Badge variant="success">En cours</Badge>;
}
