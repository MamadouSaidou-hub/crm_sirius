"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Loader2, Search } from "lucide-react";
import { useMockUser } from "@/lib/mock-auth";
import type { Insurer, User } from "@/lib/types";
import { canManageClients } from "@/lib/permissions";
import { fullDate } from "@/lib/date";
import { addMonthsIso, todayIso } from "@/lib/portfolio";
import { formatNumber } from "@/lib/utils";
import { fetchInsurers } from "@/lib/data/insurers";
import { fetchAssignableCommercials } from "@/lib/data/profiles";
import { RENEWAL_WINDOW_DAYS } from "@/lib/data/clients";
import {
  fetchPayrollContracts,
  fetchPayrollProducts,
  type PayrollContract,
  type PayrollProduct,
} from "@/lib/data/payroll";
import {
  fetchCommissionAgreements,
  fetchRemunerationPlans,
} from "@/lib/data/commissions";
import { decoratePolicies, type PortfolioPolicy } from "@/lib/data/portfolio";
import {
  POLICIES_PAGE_SIZE,
  fetchPoliciesPage,
  type PolicyOrigin,
  type PolicyStatus,
} from "@/lib/data/policies-register";
import type {
  CommissionAgreement,
  RemunerationPlanEntry,
} from "@/lib/payroll/rates";
import { PageHeader } from "@/components/shared/page-header";
import { Forbidden } from "@/components/shared/forbidden";
import { EmptyState } from "@/components/shared/empty-state";
import { ExpiryBadge } from "@/components/shared/expiry-badge";
import { PoliciesList } from "@/components/portfolio/policies-list";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const STATUS_LABELS: Record<PolicyStatus, string> = {
  all: "Tous les statuts",
  active: "En cours",
  expiring: `À renouveler (${RENEWAL_WINDOW_DAYS} j)`,
  expired: "Expirées",
};
const ORIGIN_LABELS: Record<PolicyOrigin, string> = {
  all: "Toutes origines",
  cabinet: "Clients du cabinet",
  commercial: "Apportées par un commercial",
};

function asStatus(value: string | null): PolicyStatus {
  return value === "active" || value === "expiring" || value === "expired" ? value : "all";
}
function asOrigin(value: string | null): PolicyOrigin {
  return value === "cabinet" || value === "commercial" ? value : "all";
}

interface Reference {
  products: PayrollProduct[];
  insurers: Insurer[];
  commercials: User[];
  agreements: CommissionAgreement[];
  plans: RemunerationPlanEntry[];
}

/** IARD policies, filtered and paginated on the server. */
function IardPolicies({ reference }: { reference: Reference }) {
  const params = useSearchParams();
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [insurerId, setInsurerId] = useState("all");
  const [origin, setOrigin] = useState<PolicyOrigin>(asOrigin(params.get("origin")));
  const [status, setStatus] = useState<PolicyStatus>(asStatus(params.get("status")));
  const [page, setPage] = useState(0);
  const [data, setData] = useState<{ items: PortfolioPolicy[]; total: number } | null>(null);
  const [failed, setFailed] = useState(false);

  const today = todayIso();

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(query);
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let active = true;
    fetchPoliciesPage({ query: search, page, insurerId, origin, status }, RENEWAL_WINDOW_DAYS)
      .then(({ items, total }) => {
        if (!active) return;
        const insurerNames = new Map(reference.insurers.map((i) => [i.id, i.shortName]));
        const commercialNames = new Map(reference.commercials.map((c) => [c.id, c.name]));
        setData({
          items: decoratePolicies(
            items,
            reference.products,
            insurerNames,
            commercialNames,
            reference.agreements,
            reference.plans,
          ),
          total,
        });
        setFailed(false);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [search, page, insurerId, origin, status, reference]);

  const total = data?.total ?? 0;
  const lastPage = Math.max(0, Math.ceil(total / POLICIES_PAGE_SIZE) - 1);
  const filtered = search !== "" || insurerId !== "all" || origin !== "all" || status !== "all";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Assuré ou immatriculation"
            aria-label="Rechercher une police"
            className="pl-9"
          />
        </div>
        <Select
          value={status}
          onValueChange={(v) => {
            setStatus(v as PolicyStatus);
            setPage(0);
          }}
        >
          <SelectTrigger className="w-48" aria-label="Filtrer par statut">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(STATUS_LABELS) as PolicyStatus[]).map((s) => (
              <SelectItem key={s} value={s}>
                {STATUS_LABELS[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={insurerId}
          onValueChange={(v) => {
            setInsurerId(v);
            setPage(0);
          }}
        >
          <SelectTrigger className="w-44" aria-label="Filtrer par compagnie">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toutes les compagnies</SelectItem>
            {reference.insurers.map((i) => (
              <SelectItem key={i.id} value={i.id}>
                {i.shortName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={origin}
          onValueChange={(v) => {
            setOrigin(v as PolicyOrigin);
            setPage(0);
          }}
        >
          <SelectTrigger className="w-56" aria-label="Filtrer par origine">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(ORIGIN_LABELS) as PolicyOrigin[]).map((o) => (
              <SelectItem key={o} value={o}>
                {ORIGIN_LABELS[o]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {filtered && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setQuery("");
              setSearch("");
              setInsurerId("all");
              setOrigin("all");
              setStatus("all");
              setPage(0);
            }}
          >
            Effacer les filtres
          </Button>
        )}
      </div>

      {failed && (
        <p className="rounded-md border border-sirius-danger/40 bg-sirius-danger/10 p-3 text-sm text-sirius-danger">
          Impossible de charger les polices.
        </p>
      )}

      {data === null && !failed ? (
        <div className="flex items-center justify-center gap-2 rounded-lg border border-border py-16 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Chargement des polices…
        </div>
      ) : data && data.items.length === 0 ? (
        <EmptyState
          icon={Search}
          title={filtered ? "Aucune police ne correspond" : "Aucune police pour le moment"}
          description={
            filtered
              ? "Essayez d'autres filtres."
              : "Les polices saisies depuis une fiche client apparaissent ici."
          }
        />
      ) : (
        data && (
          <>
            <p className="text-sm text-muted-foreground">
              {total.toLocaleString("fr-FR")} police{total > 1 ? "s" : ""} · montants en FCFA
            </p>
            <PoliciesList policies={data.items} today={today} />
            {total > POLICIES_PAGE_SIZE && (
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">
                  Page {page + 1} sur {lastPage + 1}
                </p>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page === 0}
                    onClick={() => setPage(page - 1)}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Précédent
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page >= lastPage}
                    onClick={() => setPage(page + 1)}
                  >
                    Suivant
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}

/** Life / retirement contracts: signature date, and an end date worked out from the duration. */
function VieContracts({ reference }: { reference: Reference }) {
  const [contracts, setContracts] = useState<PayrollContract[] | null>(null);
  const [query, setQuery] = useState("");
  const today = todayIso();

  useEffect(() => {
    let active = true;
    fetchPayrollContracts()
      .then((rows) => active && setContracts(rows))
      .catch(() => active && setContracts([]));
    return () => {
      active = false;
    };
  }, []);

  const rows = useMemo(() => {
    const productById = new Map(reference.products.map((p) => [p.id, p]));
    const insurerNames = new Map(reference.insurers.map((i) => [i.id, i.shortName]));
    const commercialNames = new Map(reference.commercials.map((c) => [c.id, c.name]));
    const text = query.trim().toLowerCase();
    return (contracts ?? [])
      .filter((c) => text === "" || c.clientName.toLowerCase().includes(text))
      .map((c) => {
        const product = productById.get(c.produitId);
        return {
          contract: c,
          end: addMonthsIso(c.dateSignature, c.durationMonths),
          product: product
            ? [insurerNames.get(product.insurerId), product.label].filter(Boolean).join(" · ")
            : "Produit",
          commercial: commercialNames.get(c.commercialId) ?? "—",
        };
      });
  }, [contracts, query, reference]);

  if (contracts === null) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Chargement des contrats…
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Client"
          aria-label="Rechercher un contrat"
          className="pl-9"
        />
      </div>
      {rows.length === 0 ? (
        <EmptyState
          icon={Search}
          title="Aucun contrat"
          description="Les contrats vie / retraite saisis dans la paie apparaissent ici."
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Client</TableHead>
                <TableHead>Produit</TableHead>
                <TableHead>Commercial</TableHead>
                <TableHead>Signature</TableHead>
                <TableHead>Fin prévue</TableHead>
                <TableHead>Statut</TableHead>
                <TableHead className="text-right">Cotisation</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ contract, end, product, commercial }) => (
                <TableRow key={contract.id}>
                  <TableCell className="font-medium">{contract.clientName}</TableCell>
                  <TableCell>{product}</TableCell>
                  <TableCell>{commercial}</TableCell>
                  <TableCell>{fullDate(`${contract.dateSignature}T12:00:00`)}</TableCell>
                  <TableCell>{fullDate(`${end}T12:00:00`)}</TableCell>
                  <TableCell>
                    {contract.status === "resilie" ? (
                      <Badge variant="danger">Résilié</Badge>
                    ) : end < today ? (
                      <Badge variant="muted">Terminé</Badge>
                    ) : (
                      <ExpiryBadge expiry={end} today={today} />
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatNumber(contract.cotisationReference)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

function PoliciesContent() {
  const { user } = useMockUser();
  const allowed = canManageClients(user.role);
  const [reference, setReference] = useState<Reference | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!allowed) return;
    let active = true;
    Promise.all([
      fetchPayrollProducts(),
      fetchInsurers(),
      fetchAssignableCommercials(user),
      fetchCommissionAgreements(),
      fetchRemunerationPlans(),
    ])
      .then(([products, insurers, commercials, agreements, plans]) => {
        if (active) setReference({ products, insurers, commercials, agreements, plans });
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [allowed, user]);

  if (!allowed) {
    return (
      <Forbidden message="Le registre des polices est réservé à la gestionnaire et à la direction." />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Polices"
        description="Toutes les polices du cabinet, avec leurs dates de début et de fin"
      />
      {failed ? (
        <p className="rounded-md border border-sirius-danger/40 bg-sirius-danger/10 p-3 text-sm text-sirius-danger">
          Impossible de charger les données.
        </p>
      ) : reference === null ? (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : (
        <Tabs defaultValue="iard">
          <TabsList>
            <TabsTrigger value="iard">IARD</TabsTrigger>
            <TabsTrigger value="vie">Vie / Retraite</TabsTrigger>
          </TabsList>
          <TabsContent value="iard" className="mt-4">
            <IardPolicies reference={reference} />
          </TabsContent>
          <TabsContent value="vie" className="mt-4">
            <VieContracts reference={reference} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}

export default function PoliciesPage() {
  // useSearchParams needs a Suspense boundary during static rendering.
  return (
    <Suspense fallback={null}>
      <PoliciesContent />
    </Suspense>
  );
}
