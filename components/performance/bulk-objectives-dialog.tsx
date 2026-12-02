"use client";

import { useState } from "react";
import { toast } from "sonner";
import { upsertObjectives } from "@/lib/data/performance";
import { periodLabel } from "@/lib/date";
import { OBJECTIF_MENSUEL_COMMERCIAL } from "@/lib/payroll/config";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface BulkMember {
  id: string;
  name: string;
  /** Objective currently applied (the default when none was set). */
  target: number;
}

interface BulkObjectivesDialogProps {
  open: boolean;
  members: BulkMember[];
  period: string;
  /** Current user id, recorded as the one who set the objectives. */
  setBy: string;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

export function BulkObjectivesDialog({
  open,
  members,
  period,
  setBy,
  onOpenChange,
  onSaved,
}: BulkObjectivesDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        {/* Mounted only while open: the form starts fresh each time. */}
        {open && (
          <BulkForm
            members={members}
            period={period}
            setBy={setBy}
            onClose={() => onOpenChange(false)}
            onSaved={onSaved}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function BulkForm({
  members,
  period,
  setBy,
  onClose,
  onSaved,
}: {
  members: BulkMember[];
  period: string;
  setBy: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(members.map((m) => [m.id, String(m.target)])),
  );
  const [common, setCommon] = useState(String(OBJECTIF_MENSUEL_COMMERCIAL));
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);

  const applyToAll = () => {
    const amount = Number(common);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError(true);
      return;
    }
    setError(false);
    setValues(Object.fromEntries(members.map((m) => [m.id, String(amount)])));
  };

  const handleSubmit = async () => {
    const entries = members.map((m) => ({
      userId: m.id,
      targetAmount: Number(values[m.id]),
    }));
    if (entries.some((e) => !Number.isFinite(e.targetAmount) || e.targetAmount <= 0)) {
      setError(true);
      return;
    }
    setSaving(true);
    try {
      await upsertObjectives(entries, setBy, period);
      toast.success("Objectifs enregistrés", {
        description: `${entries.length} commerciaux · ${periodLabel(period)}`,
      });
      onSaved();
      onClose();
    } catch {
      toast.error("Enregistrement impossible. Vérifiez vos droits.");
      setSaving(false);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Objectifs de l&apos;équipe — {periodLabel(period)}</DialogTitle>
      </DialogHeader>
      <div className="space-y-4">
        <div className="flex items-end gap-2">
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="bulk-common">Même objectif pour tous (FCFA)</Label>
            <Input
              id="bulk-common"
              type="number"
              step={50_000}
              min={1}
              value={common}
              onChange={(e) => {
                setCommon(e.target.value);
                if (error) setError(false);
              }}
            />
          </div>
          <Button type="button" variant="outline" onClick={applyToAll}>
            Appliquer à tous
          </Button>
        </div>

        <div className="space-y-2">
          {members.map((m) => (
            <div key={m.id} className="flex items-center gap-3">
              <Label htmlFor={`bulk-${m.id}`} className="min-w-0 flex-1 truncate">
                {m.name}
              </Label>
              <Input
                id={`bulk-${m.id}`}
                type="number"
                step={50_000}
                min={1}
                className="w-36"
                value={values[m.id] ?? ""}
                onChange={(e) => {
                  setValues((prev) => ({ ...prev, [m.id]: e.target.value }));
                  if (error) setError(false);
                }}
              />
            </div>
          ))}
        </div>

        {error && (
          <p className="text-xs text-sirius-danger">
            Chaque objectif doit être un montant supérieur à 0.
          </p>
        )}
      </div>
      <DialogFooter>
        <Button variant="ghost" onClick={onClose} disabled={saving}>
          Annuler
        </Button>
        <Button onClick={handleSubmit} disabled={saving}>
          Enregistrer pour tous
        </Button>
      </DialogFooter>
    </>
  );
}
