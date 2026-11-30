"use client";

import { useEffect, useMemo, useReducer, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Loader2, Mail, MapPin, Pencil, Phone, ShieldPlus } from "lucide-react";
import { useMockUser } from "@/lib/mock-auth";
import type { Insurer, User } from "@/lib/types";
import { canManageClients } from "@/lib/permissions";
import { CLIENT_TYPE_LABELS } from "@/lib/clients";
import {
  fetchClient,
  fetchClientPolicies,
  type CabinetClient,
} from "@/lib/data/clients";
import { fetchInsurers } from "@/lib/data/insurers";
import { fetchAssignableCommercials } from "@/lib/data/profiles";
import { fetchPayrollProducts, type PayrollPolicy, type PayrollProduct } from "@/lib/data/payroll";
import {
  fetchCommissionAgreements,
  fetchRemunerationPlans,
} from "@/lib/data/commissions";
import type {
  CommissionAgreement,
  RemunerationPlanEntry,
} from "@/lib/payroll/rates";
import { evaluatePolicy, type PolicyEvaluated } from "@/lib/payroll/policies";
import { Forbidden } from "@/components/shared/forbidden";
import { PageHeader } from "@/components/shared/page-header";
import { ClientFormDialog } from "@/components/clients/client-form-dialog";
import { ClientPolicies } from "@/components/clients/client-policies";
import { PolicyDialog } from "@/components/payroll/policy-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

interface Loaded {
  client: CabinetClient | null;
  policies: PayrollPolicy[];
  products: PayrollProduct[];
  insurers: Insurer[];
  commercials: User[];
  agreements: CommissionAgreement[];
  plans: RemunerationPlanEntry[];
}

export default function ClientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useMockUser();
  const allowed = canManageClients(user.role);

  const [version, refresh] = useReducer((x: number) => x + 1, 0);
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  useEffect(() => {
    if (!allowed) return;
    let active = true;
    Promise.all([
      fetchClient(id),
      fetchClientPolicies(id),
      fetchPayrollProducts(),
      fetchInsurers(),
      fetchAssignableCommercials(user),
      fetchCommissionAgreements(),
      fetchRemunerationPlans(),
    ])
      .then(
        ([client, policies, products, insurers, commercials, agreements, plans]) => {
          if (!active) return;
          setData({ client, policies, products, insurers, commercials, agreements, plans });
          setFailed(false);
        },
      )
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [allowed, id, user, version]);

  // Each policy is priced on its own: one product without a rate must not hide the others.
  const evaluated = useMemo(() => {
    const result = new Map<string, PolicyEvaluated>();
    if (!data) return result;
    const productById = new Map(data.products.map((p) => [p.id, p]));
    for (const policy of data.policies) {
      const product = productById.get(policy.produitId);
      if (!product) continue;
      try {
        result.set(
          policy.id,
          evaluatePolicy(
            policy,
            {
              insurerId: product.insurerId,
              productId: product.id,
              productType: product.productType,
            },
            data.agreements,
            data.plans,
          ),
        );
      } catch {
        // No agreement for this product at that date: the commission shows "—".
      }
    }
    return result;
  }, [data]);

  if (!allowed) {
    return (
      <Forbidden message="Les clients du cabinet sont réservés à la gestionnaire et à la direction." />
    );
  }

  if (failed) {
    return (
      <p className="rounded-md border border-sirius-danger/40 bg-sirius-danger/10 p-3 text-sm text-sirius-danger">
        Impossible de charger ce client. Vérifiez que le script 14 est exécuté.
      </p>
    );
  }

  if (data === null) {
    return (
      <div className="flex items-center justify-center py-24 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  const { client } = data;
  if (!client) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">Client introuvable.</p>
        <Button asChild variant="outline" size="sm">
          <Link href="/clients">
            <ArrowLeft className="h-4 w-4" />
            Retour aux clients
          </Link>
        </Button>
      </div>
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  const insurerNames = new Map(data.insurers.map((i) => [i.id, i.shortName]));
  const policyProducts = data.products.filter((p) => p.commissionMode === "per_policy");

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/clients">
          <ArrowLeft className="h-4 w-4" />
          Clients
        </Link>
      </Button>

      <PageHeader
        title={client.name}
        description={`${CLIENT_TYPE_LABELS[client.clientType]} · client depuis le ${new Date(client.createdAt).toLocaleDateString("fr-FR")}`}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
              <Pencil className="h-4 w-4" />
              Modifier
            </Button>
            <PolicyDialog
              allowCabinet
              client={{ id: client.id, name: client.name }}
              commercials={data.commercials}
              products={policyProducts}
              agreements={data.agreements}
              plans={data.plans}
              userId={user.id}
              onCreated={refresh}
            />
          </>
        }
      />

      <Card>
        <CardContent className="grid gap-3 p-5 text-sm sm:grid-cols-3">
          <p className="flex items-center gap-2">
            <Phone className="h-4 w-4 text-muted-foreground" />
            {client.phone ?? <span className="text-muted-foreground">Pas de téléphone</span>}
          </p>
          <p className="flex items-center gap-2 break-all">
            <Mail className="h-4 w-4 shrink-0 text-muted-foreground" />
            {client.email ?? <span className="text-muted-foreground">Pas d&apos;email</span>}
          </p>
          <p className="flex items-center gap-2">
            <MapPin className="h-4 w-4 shrink-0 text-muted-foreground" />
            {client.address ?? <span className="text-muted-foreground">Pas d&apos;adresse</span>}
          </p>
          {client.note && (
            <p className="whitespace-pre-line text-muted-foreground sm:col-span-3">
              {client.note}
            </p>
          )}
        </CardContent>
      </Card>

      <section className="space-y-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          <ShieldPlus className="h-4 w-4" />
          Polices
          <Badge variant="outline">{data.policies.length}</Badge>
        </h2>
        {data.policies.length === 0 ? (
          <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">
            Aucune police pour ce client. Ajoutez la première avec « Nouvelle police IARD ».
          </p>
        ) : (
          <ClientPolicies
            policies={data.policies}
            evaluated={evaluated}
            products={data.products}
            commercials={data.commercials}
            insurerNames={insurerNames}
            today={today}
          />
        )}
      </section>

      <ClientFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        client={client}
        onSaved={refresh}
      />
    </div>
  );
}
