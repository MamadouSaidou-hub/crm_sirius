import type { User } from "@/lib/types";
import type { PayrollPolicy, PayrollProduct } from "@/lib/data/payroll";
import type { PolicyEvaluated } from "@/lib/payroll/policies";
import { fullDate } from "@/lib/date";
import { formatNumber } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export interface ClientPoliciesProps {
  policies: PayrollPolicy[];
  /** Priced policies by id; absent when no commission agreement covers the product. */
  evaluated: Map<string, PolicyEvaluated>;
  products: PayrollProduct[];
  commercials: User[];
  /** Insurer short name by id. */
  insurerNames: Map<string, string>;
  /** 'YYYY-MM-DD' of today, to tell expired policies from running ones. */
  today: string;
}

function StatusBadge({ policy, today }: { policy: PayrollPolicy; today: string }) {
  if (!policy.dateExpiration) return <span className="text-muted-foreground">—</span>;
  return policy.dateExpiration < today ? (
    <Badge variant="muted">Expirée</Badge>
  ) : (
    <Badge variant="success">En cours</Badge>
  );
}

/** A client's policies, newest first: table on desktop, cards on phones. */
export function ClientPolicies({
  policies,
  evaluated,
  products,
  commercials,
  insurerNames,
  today,
}: ClientPoliciesProps) {
  const productById = new Map(products.map((p) => [p.id, p]));
  const commercialById = new Map(commercials.map((c) => [c.id, c.name]));

  const productLabel = (policy: PayrollPolicy) => {
    const product = productById.get(policy.produitId);
    if (!product) return "Produit";
    const insurer = insurerNames.get(product.insurerId);
    return insurer ? `${insurer} · ${product.label}` : product.label;
  };
  const origin = (policy: PayrollPolicy) =>
    policy.commercialId
      ? (commercialById.get(policy.commercialId) ?? "Commercial")
      : "Cabinet";
  const commission = (policy: PayrollPolicy) => {
    const result = evaluated.get(policy.id);
    return result ? formatNumber(result.commissionCabinet) : "—";
  };

  const totalCommission = policies.reduce(
    (sum, p) => sum + (evaluated.get(p.id)?.commissionCabinet ?? 0),
    0,
  );
  const totalNet = policies.reduce((sum, p) => sum + p.primeNette, 0);

  return (
    <div className="space-y-3">
      <p className="text-right text-xs text-muted-foreground">Montants en FCFA</p>

      <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Effet</TableHead>
              <TableHead>Expiration</TableHead>
              <TableHead>Produit</TableHead>
              <TableHead>Référence</TableHead>
              <TableHead>Origine</TableHead>
              <TableHead className="text-right">Prime nette</TableHead>
              <TableHead className="text-right">Commission cabinet</TableHead>
              <TableHead>Statut</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {policies.map((policy) => (
              <TableRow key={policy.id}>
                <TableCell>{fullDate(`${policy.dateEffet}T12:00:00`)}</TableCell>
                <TableCell>
                  {policy.dateExpiration
                    ? fullDate(`${policy.dateExpiration}T12:00:00`)
                    : "—"}
                </TableCell>
                <TableCell>{productLabel(policy)}</TableCell>
                <TableCell className="text-muted-foreground">
                  {policy.reference ?? "—"}
                </TableCell>
                <TableCell>{origin(policy)}</TableCell>
                <TableCell className="text-right">
                  {formatNumber(policy.primeNette)}
                </TableCell>
                <TableCell className="text-right font-semibold">
                  {commission(policy)}
                </TableCell>
                <TableCell>
                  <StatusBadge policy={policy} today={today} />
                </TableCell>
              </TableRow>
            ))}
            <TableRow className="bg-muted/30 font-semibold hover:bg-muted/30">
              <TableCell colSpan={5}>
                Total — {policies.length} police{policies.length > 1 ? "s" : ""}
              </TableCell>
              <TableCell className="text-right">{formatNumber(totalNet)}</TableCell>
              <TableCell className="text-right">
                {formatNumber(totalCommission)}
              </TableCell>
              <TableCell />
            </TableRow>
          </TableBody>
        </Table>
      </div>

      <div className="space-y-3 md:hidden">
        {policies.map((policy) => (
          <Card key={policy.id}>
            <CardContent className="space-y-2 p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="font-medium">{productLabel(policy)}</p>
                <StatusBadge policy={policy} today={today} />
              </div>
              <p className="text-sm text-muted-foreground">
                {fullDate(`${policy.dateEffet}T12:00:00`)}
                {policy.dateExpiration
                  ? ` → ${fullDate(`${policy.dateExpiration}T12:00:00`)}`
                  : ""}
                {policy.reference ? ` · ${policy.reference}` : ""}
              </p>
              <dl className="grid grid-cols-3 gap-2 text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">Origine</dt>
                  <dd>{origin(policy)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Prime nette</dt>
                  <dd>{formatNumber(policy.primeNette)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Commission</dt>
                  <dd className="font-semibold">{commission(policy)}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
