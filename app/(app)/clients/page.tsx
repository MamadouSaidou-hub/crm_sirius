"use client";

import { useEffect, useReducer, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { useMockUser } from "@/lib/mock-auth";
import { canManageClients } from "@/lib/permissions";
import { CLIENT_TYPE_LABELS, type ClientType } from "@/lib/clients";
import { fullDate } from "@/lib/date";
import { todayIso } from "@/lib/portfolio";
import {
  CLIENTS_PAGE_SIZE,
  fetchClientStats,
  fetchClientsPage,
  type ClientListItem,
  type ClientSort,
  type ClientStats,
  type CoverageFilter,
} from "@/lib/data/clients";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { Forbidden } from "@/components/shared/forbidden";
import { EmptyState } from "@/components/shared/empty-state";
import { ExpiryBadge } from "@/components/shared/expiry-badge";
import { ContactActions } from "@/components/shared/contact-actions";
import { StatCard } from "@/components/dashboard/stat-card";
import { ClientFormDialog } from "@/components/clients/client-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const SORT_LABELS: Record<ClientSort, string> = {
  name: "Nom (A → Z)",
  recent: "Plus récents",
  expiry: "Échéance la plus proche",
};

/** The renewal info of a client: nearest end date, or how long ago it ended. */
function Renewal({ client, today }: { client: ClientListItem; today: string }) {
  if (client.nextExpiry) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <ExpiryBadge expiry={client.nextExpiry} today={today} />
        <span className="text-xs text-muted-foreground">
          jusqu&apos;au {fullDate(`${client.nextExpiry}T12:00:00`)}
        </span>
      </div>
    );
  }
  if (client.lastExpiry) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="muted">Expirée</Badge>
        <span className="text-xs text-muted-foreground">
          le {fullDate(`${client.lastExpiry}T12:00:00`)}
        </span>
      </div>
    );
  }
  return <span className="text-sm text-muted-foreground">Aucune police</span>;
}

/** A counter that also works as a filter: click it to list those clients. */
function FilterCard({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "rounded-lg text-left outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-ring",
        active && "ring-2 ring-sirius-gold",
      )}
    >
      {children}
    </button>
  );
}

export default function ClientsPage() {
  const { user } = useMockUser();
  const router = useRouter();
  const allowed = canManageClients(user.role);

  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [type, setType] = useState<ClientType | "all">("all");
  const [coverage, setCoverage] = useState<CoverageFilter>("all");
  const [sort, setSort] = useState<ClientSort>("name");
  const [version, refresh] = useReducer((x: number) => x + 1, 0);
  const [data, setData] = useState<{ items: ClientListItem[]; total: number } | null>(null);
  const [stats, setStats] = useState<ClientStats | null>(null);
  const [failed, setFailed] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  const today = todayIso();

  // Wait for a pause in typing before searching, and go back to the first page.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(query);
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!allowed) return;
    let active = true;
    fetchClientsPage({ query: search, page, type, coverage, sort })
      .then((result) => {
        if (!active) return;
        setData(result);
        setFailed(false);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [allowed, search, page, type, coverage, sort, version]);

  useEffect(() => {
    if (!allowed) return;
    let active = true;
    fetchClientStats()
      .then((result) => active && setStats(result))
      .catch(() => active && setStats(null));
    return () => {
      active = false;
    };
  }, [allowed, version]);

  if (!allowed) {
    return (
      <Forbidden message="Les clients du cabinet sont réservés à la gestionnaire et à la direction." />
    );
  }

  const choose = (next: CoverageFilter) => {
    setCoverage(next);
    setPage(0);
  };
  const total = data?.total ?? 0;
  const lastPage = Math.max(0, Math.ceil(total / CLIENTS_PAGE_SIZE) - 1);
  const filtered = search !== "" || type !== "all" || coverage !== "all";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Clients du cabinet"
        description={
          data === null
            ? "Chargement…"
            : `${total.toLocaleString("fr-FR")} client${total > 1 ? "s" : ""}${filtered ? " correspondent aux filtres" : ""}`
        }
        actions={
          <Button onClick={() => setFormOpen(true)}>
            <UserPlus className="h-4 w-4" />
            Nouveau client
          </Button>
        }
      />

      {stats && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <FilterCard active={coverage === "all"} onClick={() => choose("all")}>
            <StatCard label="Clients" value={stats.total.toLocaleString("fr-FR")} icon={Users} tone="teal" />
          </FilterCard>
          <FilterCard active={coverage === "active"} onClick={() => choose("active")}>
            <StatCard
              label="Couverts"
              value={stats.covered.toLocaleString("fr-FR")}
              icon={ShieldCheck}
              tone="success"
              hint="Au moins une police en cours"
            />
          </FilterCard>
          <FilterCard active={coverage === "expiring"} onClick={() => choose("expiring")}>
            <StatCard
              label="À renouveler"
              value={stats.expiringSoon.toLocaleString("fr-FR")}
              icon={CalendarClock}
              tone={stats.expiringSoon > 0 ? "gold" : "success"}
              hint="Échéance dans 30 jours"
            />
          </FilterCard>
          <FilterCard active={coverage === "inactive"} onClick={() => choose("inactive")}>
            <StatCard
              label="Sans police en cours"
              value={stats.uncovered.toLocaleString("fr-FR")}
              icon={ShieldAlert}
              tone={stats.uncovered > 0 ? "danger" : "success"}
              hint="Expirée ou jamais souscrite"
            />
          </FilterCard>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nom, téléphone ou immatriculation"
            aria-label="Rechercher un client"
            className="pl-9"
          />
        </div>
        <Select
          value={type}
          onValueChange={(v) => {
            setType(v as ClientType | "all");
            setPage(0);
          }}
        >
          <SelectTrigger className="w-44" aria-label="Filtrer par type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous les types</SelectItem>
            {(Object.keys(CLIENT_TYPE_LABELS) as ClientType[]).map((t) => (
              <SelectItem key={t} value={t}>
                {CLIENT_TYPE_LABELS[t]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={sort}
          onValueChange={(v) => {
            setSort(v as ClientSort);
            setPage(0);
          }}
        >
          <SelectTrigger className="w-56" aria-label="Trier">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(SORT_LABELS) as ClientSort[]).map((s) => (
              <SelectItem key={s} value={s}>
                {SORT_LABELS[s]}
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
              setType("all");
              setCoverage("all");
              setPage(0);
            }}
          >
            Effacer les filtres
          </Button>
        )}
      </div>

      {failed && (
        <p className="rounded-md border border-sirius-danger/40 bg-sirius-danger/10 p-3 text-sm text-sirius-danger">
          Impossible de charger les clients. Vérifiez que les scripts 14 et 15
          sont exécutés et que vous avez les droits.
        </p>
      )}

      {data === null && !failed ? (
        <div className="flex items-center justify-center gap-2 rounded-lg border border-border py-16 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Chargement des clients…
        </div>
      ) : data && data.items.length === 0 ? (
        <EmptyState
          icon={Search}
          title={filtered ? "Aucun client ne correspond" : "Aucun client pour le moment"}
          description={
            filtered
              ? "Essayez d'autres filtres ou un autre nom."
              : "Ajoutez votre premier client avec le bouton « Nouveau client »."
          }
        />
      ) : (
        data && (
          <>
            {/* Tablet and desktop: table */}
            <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nom</TableHead>
                    <TableHead>Téléphone</TableHead>
                    <TableHead className="text-right">Polices</TableHead>
                    <TableHead>Échéance</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.items.map((client) => (
                    <TableRow
                      key={client.id}
                      className="cursor-pointer"
                      onClick={() => router.push(`/clients/${client.id}`)}
                    >
                      <TableCell>
                        <Link
                          href={`/clients/${client.id}`}
                          className="font-medium hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {client.name}
                        </Link>
                        <div className="text-xs text-muted-foreground">
                          {CLIENT_TYPE_LABELS[client.clientType]}
                          {client.email ? ` · ${client.email}` : ""}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <span>{client.phone ?? "—"}</span>
                          <ContactActions phone={client.phone} />
                        </div>
                      </TableCell>
                      <TableCell className="text-right">{client.policyCount}</TableCell>
                      <TableCell>
                        <Renewal client={client} today={today} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Phone: one card per client */}
            <div className="space-y-3 md:hidden">
              {data.items.map((client) => (
                <Card key={client.id}>
                  <CardContent className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <Link href={`/clients/${client.id}`} className="font-medium hover:underline">
                        {client.name}
                      </Link>
                      <Badge variant="outline">
                        {CLIENT_TYPE_LABELS[client.clientType]}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
                      <span>
                        {client.phone ?? "Pas de téléphone"} · {client.policyCount}{" "}
                        police{client.policyCount > 1 ? "s" : ""}
                      </span>
                      <ContactActions phone={client.phone} />
                    </div>
                    <Renewal client={client} today={today} />
                  </CardContent>
                </Card>
              ))}
            </div>

            {total > CLIENTS_PAGE_SIZE && (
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

      <ClientFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        onSaved={(id) => {
          refresh();
          router.push(`/clients/${id}`);
        }}
      />
    </div>
  );
}
