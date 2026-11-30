"use client";

import { useEffect, useReducer, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Loader2, Search, UserPlus } from "lucide-react";
import { useMockUser } from "@/lib/mock-auth";
import { canManageClients } from "@/lib/permissions";
import { CLIENT_TYPE_LABELS } from "@/lib/clients";
import {
  CLIENTS_PAGE_SIZE,
  fetchClientsPage,
  type ClientListItem,
} from "@/lib/data/clients";
import { PageHeader } from "@/components/shared/page-header";
import { Forbidden } from "@/components/shared/forbidden";
import { EmptyState } from "@/components/shared/empty-state";
import { ClientFormDialog } from "@/components/clients/client-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default function ClientsPage() {
  const { user } = useMockUser();
  const router = useRouter();
  const allowed = canManageClients(user.role);

  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [version, refresh] = useReducer((x: number) => x + 1, 0);
  const [data, setData] = useState<{ items: ClientListItem[]; total: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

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
    fetchClientsPage(search, page)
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
  }, [allowed, search, page, version]);

  if (!allowed) {
    return (
      <Forbidden message="Les clients du cabinet sont réservés à la gestionnaire et à la direction." />
    );
  }

  const total = data?.total ?? 0;
  const lastPage = Math.max(0, Math.ceil(total / CLIENTS_PAGE_SIZE) - 1);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Clients du cabinet"
        description={
          data === null
            ? "Chargement…"
            : `${total.toLocaleString("fr-FR")} client${total > 1 ? "s" : ""}${search ? " trouvé" + (total > 1 ? "s" : "") : ""}`
        }
        actions={
          <Button onClick={() => setFormOpen(true)}>
            <UserPlus className="h-4 w-4" />
            Nouveau client
          </Button>
        }
      />

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher par nom ou téléphone"
          aria-label="Rechercher un client"
          className="pl-9"
        />
      </div>

      {failed && (
        <p className="rounded-md border border-sirius-danger/40 bg-sirius-danger/10 p-3 text-sm text-sirius-danger">
          Impossible de charger les clients. Vérifiez que le script 14 est exécuté
          et que vous avez les droits.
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
          title={search ? "Aucun client trouvé" : "Aucun client pour le moment"}
          description={
            search
              ? "Essayez un autre nom ou un autre numéro."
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
                    <TableHead>Type</TableHead>
                    <TableHead>Téléphone</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead className="text-right">Polices</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.items.map((client) => (
                    <TableRow
                      key={client.id}
                      className="cursor-pointer"
                      onClick={() => router.push(`/clients/${client.id}`)}
                    >
                      <TableCell className="font-medium">
                        <Link
                          href={`/clients/${client.id}`}
                          className="hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {client.name}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {CLIENT_TYPE_LABELS[client.clientType]}
                        </Badge>
                      </TableCell>
                      <TableCell>{client.phone ?? "—"}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {client.email ?? "—"}
                      </TableCell>
                      <TableCell className="text-right">{client.policyCount}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Phone: one card per client */}
            <div className="space-y-3 md:hidden">
              {data.items.map((client) => (
                <Link key={client.id} href={`/clients/${client.id}`} className="block">
                  <Card>
                    <CardContent className="space-y-1 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-medium">{client.name}</p>
                        <Badge variant="outline">
                          {CLIENT_TYPE_LABELS[client.clientType]}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {client.phone ?? "Pas de téléphone"} · {client.policyCount}{" "}
                        police{client.policyCount > 1 ? "s" : ""}
                      </p>
                    </CardContent>
                  </Card>
                </Link>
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
