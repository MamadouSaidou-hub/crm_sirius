"use client";

import { useState } from "react";
import {
  Check,
  CircleCheck,
  CircleHelp,
  CircleX,
  MessageCircle,
  Phone,
  RefreshCw,
  Save,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";
import {
  RENEWAL_STATUS_LABELS,
  updateRenewal,
  type RenewalRow,
  type RenewalStatus,
} from "@/lib/data/renewals";
import { fullDate } from "@/lib/date";
import { todayIso } from "@/lib/portfolio";
import { formatFCFA } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { ExpiryBadge } from "@/components/shared/expiry-badge";

interface RenewalCardProps {
  row: RenewalRow;
  onChanged: () => void;
  /** Open the "new policy" dialog pre-filled with this row to renew it. */
  onRenew?: (row: RenewalRow) => void;
}

const STATUS_BADGE: Record<
  RenewalStatus,
  { label: string; variant: "warning" | "teal" | "success" | "danger" | "muted" }
> = {
  a_relancer: { label: RENEWAL_STATUS_LABELS.a_relancer, variant: "warning" },
  contacte: { label: RENEWAL_STATUS_LABELS.contacte, variant: "teal" },
  renouvele: { label: RENEWAL_STATUS_LABELS.renouvele, variant: "success" },
  perdu: { label: RENEWAL_STATUS_LABELS.perdu, variant: "danger" },
  sans_reponse: { label: RENEWAL_STATUS_LABELS.sans_reponse, variant: "muted" },
};

/** One row of the renewal pipeline: policy facts + status controls + note. */
export function RenewalCard({ row, onChanged, onRenew }: RenewalCardProps) {
  const [note, setNote] = useState(row.renewalNote ?? "");
  const [followup, setFollowup] = useState(row.renewalFollowupDate ?? "");
  const [saving, setSaving] = useState<RenewalStatus | "note" | null>(null);

  const today = todayIso();
  const statusBadge = row.renewalStatus ? STATUS_BADGE[row.renewalStatus] : null;

  const applyStatus = async (status: RenewalStatus) => {
    setSaving(status);
    try {
      await updateRenewal(row.id, { status });
      toast.success(`Statut : ${RENEWAL_STATUS_LABELS[status]}`);
      onChanged();
    } catch {
      toast.error("Mise à jour impossible. Vérifiez vos droits.");
    } finally {
      setSaving(null);
    }
  };

  const saveNote = async () => {
    setSaving("note");
    try {
      await updateRenewal(row.id, {
        status: row.renewalStatus ?? "a_relancer",
        note: note.trim() || null,
        followupDate: followup || null,
      });
      toast.success("Note enregistrée");
      onChanged();
    } catch {
      toast.error("Enregistrement impossible.");
    } finally {
      setSaving(null);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-4 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="truncate font-medium text-foreground">
                {row.clientName}
              </p>
              {statusBadge && (
                <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {row.reference ? `${row.reference} · ` : ""}
              {row.commercialName ?? "Cabinet"} · TTC{" "}
              {formatFCFA(row.primeTtc)}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1 text-right">
            <ExpiryBadge expiry={row.dateExpiration} today={today} />
            {row.dateExpiration && (
              <span className="text-xs text-muted-foreground">
                {fullDate(`${row.dateExpiration}T12:00:00`)}
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Note : dernier contact, point à retenir, prochaine étape…"
            rows={2}
            className="resize-none"
          />
          <div className="flex flex-row gap-2 sm:flex-col">
            <Input
              type="date"
              value={followup}
              onChange={(e) => setFollowup(e.target.value)}
              className="sm:w-40"
              title="Date de rappel"
            />
            <Button
              variant="outline"
              size="sm"
              onClick={saveNote}
              disabled={saving !== null}
            >
              <Save className="h-3.5 w-3.5" />
              Enregistrer
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <ActionButton
            icon={Phone}
            label="Contacté"
            onClick={() => applyStatus("contacte")}
            busy={saving === "contacte"}
            active={row.renewalStatus === "contacte"}
          />
          <ActionButton
            icon={MessageCircle}
            label="Sans réponse"
            onClick={() => applyStatus("sans_reponse")}
            busy={saving === "sans_reponse"}
            active={row.renewalStatus === "sans_reponse"}
          />
          <ActionButton
            icon={CircleCheck}
            label="Renouvelée"
            onClick={() => applyStatus("renouvele")}
            busy={saving === "renouvele"}
            active={row.renewalStatus === "renouvele"}
            tone="success"
          />
          <ActionButton
            icon={CircleX}
            label="Perdue"
            onClick={() => applyStatus("perdu")}
            busy={saving === "perdu"}
            active={row.renewalStatus === "perdu"}
            tone="danger"
          />
          {row.renewalStatus && row.renewalStatus !== "a_relancer" && (
            <ActionButton
              icon={Undo2}
              label="Remettre à relancer"
              onClick={() => applyStatus("a_relancer")}
              busy={saving === "a_relancer"}
              active={false}
            />
          )}
          {!row.renewalStatus && (
            <ActionButton
              icon={Check}
              label="Démarrer la relance"
              onClick={() => applyStatus("a_relancer")}
              busy={saving === "a_relancer"}
              active={false}
            />
          )}
          {onRenew && row.renewalStatus !== "renouvele" && (
            <Button
              type="button"
              size="sm"
              onClick={() => onRenew(row)}
              className="ml-auto"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Créer le renouvellement
            </Button>
          )}
        </div>

        {row.renewalUpdatedAt && (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <CircleHelp className="h-3 w-3" />
            Dernier changement :{" "}
            {fullDate(row.renewalUpdatedAt)}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function ActionButton({
  icon: Icon,
  label,
  onClick,
  busy,
  active,
  tone,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  onClick: () => void;
  busy: boolean;
  active: boolean;
  tone?: "success" | "danger";
}) {
  const toneClass =
    tone === "success"
      ? "border-sirius-success/40 text-sirius-success hover:bg-sirius-success/10"
      : tone === "danger"
        ? "border-sirius-danger/40 text-sirius-danger hover:bg-sirius-danger/10"
        : "";
  return (
    <Button
      type="button"
      variant={active ? "default" : "outline"}
      size="sm"
      onClick={onClick}
      disabled={busy}
      className={active ? undefined : toneClass}
    >
      <Icon className="h-3.5 w-3.5" />
      {label}
    </Button>
  );
}
