import Link from "next/link";
import type { PortfolioPolicy } from "@/lib/data/portfolio";
import { fullDate } from "@/lib/date";
import { formatNumber } from "@/lib/utils";
import { ExpiryBadge } from "@/components/shared/expiry-badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface PoliciesListProps {
  policies: PortfolioPolicy[];
  /** 'YYYY-MM-DD' of today. */
  today: string;
  /** Show the premium and commission columns. */
  showFinancials?: boolean;
}

function ClientName({ policy }: { policy: PortfolioPolicy }) {
  return policy.clientId ? (
    <Link href={`/clients/${policy.clientId}`} className="font-medium hover:underline">
      {policy.clientName}
    </Link>
  ) : (
    <span className="font-medium">{policy.clientName}</span>
  );
}

const day = (iso: string | null) => (iso ? fullDate(`${iso}T12:00:00`) : "—");

/**
 * Policies with their start and end dates and how close the end is: a table on
 * tablet and desktop, one card per policy on phones.
 */
export function PoliciesList({
  policies,
  today,
  showFinancials = true,
}: PoliciesListProps) {
  return (
    <>
      <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Client</TableHead>
              <TableHead>Produit</TableHead>
              <TableHead>Début</TableHead>
              <TableHead>Fin</TableHead>
              <TableHead>Échéance</TableHead>
              <TableHead>Origine</TableHead>
              {showFinancials && (
                <>
                  <TableHead className="text-right">Prime nette</TableHead>
                  <TableHead className="text-right">Commission</TableHead>
                </>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {policies.map((policy) => (
              <TableRow key={policy.id}>
                <TableCell>
                  <ClientName policy={policy} />
                  {policy.reference && (
                    <div className="text-xs text-muted-foreground">{policy.reference}</div>
                  )}
                </TableCell>
                <TableCell>
                  {[policy.insurerName, policy.productLabel].filter(Boolean).join(" · ")}
                </TableCell>
                <TableCell>{day(policy.dateEffet)}</TableCell>
                <TableCell>{day(policy.dateExpiration)}</TableCell>
                <TableCell>
                  <ExpiryBadge expiry={policy.dateExpiration} today={today} />
                </TableCell>
                <TableCell>{policy.commercialName ?? "Cabinet"}</TableCell>
                {showFinancials && (
                  <>
                    <TableCell className="text-right">
                      {formatNumber(policy.primeNette)}
                    </TableCell>
                    <TableCell className="text-right font-semibold">
                      {policy.commissionCabinet === null
                        ? "—"
                        : formatNumber(policy.commissionCabinet)}
                    </TableCell>
                  </>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="space-y-3 md:hidden">
        {policies.map((policy) => (
          <Card key={policy.id}>
            <CardContent className="space-y-2 p-4">
              <div className="flex items-start justify-between gap-3">
                <ClientName policy={policy} />
                <ExpiryBadge expiry={policy.dateExpiration} today={today} />
              </div>
              <p className="text-sm text-muted-foreground">
                {[policy.insurerName, policy.productLabel].filter(Boolean).join(" · ")}
                {policy.reference ? ` · ${policy.reference}` : ""}
              </p>
              <p className="text-sm">
                {day(policy.dateEffet)} → {day(policy.dateExpiration)}
              </p>
              <p className="text-xs text-muted-foreground">
                {policy.commercialName ?? "Cabinet"}
                {showFinancials &&
                  ` · prime nette ${formatNumber(policy.primeNette)}${
                    policy.commissionCabinet === null
                      ? ""
                      : ` · commission ${formatNumber(policy.commissionCabinet)}`
                  }`}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
