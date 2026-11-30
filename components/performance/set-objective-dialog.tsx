"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { User } from "@/lib/types";
import { fetchObjective, upsertObjective } from "@/lib/data/performance";
import { periodLabel } from "@/lib/date";
import { OBJECTIF_MENSUEL_COMMERCIAL } from "@/lib/payroll/config";
import { formatFCFA } from "@/lib/utils";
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

interface SetObjectiveDialogProps {
  /** The commercial; null keeps the dialog closed. */
  target: User | null;
  period: string;
  /** Current user id, recorded as the one who set the objective. */
  setBy: string;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

export function SetObjectiveDialog({
  target,
  period,
  setBy,
  onOpenChange,
  onSaved,
}: SetObjectiveDialogProps) {
  return (
    <Dialog open={target !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        {/* Mounted only while open: the form starts fresh each time. */}
        {target && (
          <ObjectiveForm
            target={target}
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

function ObjectiveForm({
  target,
  period,
  setBy,
  onClose,
  onSaved,
}: {
  target: User;
  period: string;
  setBy: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [amount, setAmount] = useState("");
  const [error, setError] = useState(false);

  // Start from the objective already set for this month, if any.
  useEffect(() => {
    let active = true;
    fetchObjective(target.id, period)
      .then((existing) => {
        if (active && existing) setAmount(String(existing.targetAmount));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [target.id, period]);

  const handleSubmit = async () => {
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      setError(true);
      return;
    }
    try {
      await upsertObjective(target.id, value, setBy, period);
      toast.success("Objectif défini", {
        description: `${target.name} · ${periodLabel(period)}`,
      });
      onSaved();
      onClose();
    } catch {
      toast.error("Enregistrement impossible. Vérifiez vos droits.");
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Objectif — {target.name}</DialogTitle>
      </DialogHeader>
      <div className="space-y-4">
        <p className="text-xs text-muted-foreground">
          Période : {periodLabel(period)}. Sans objectif saisi, c&apos;est{" "}
          {formatFCFA(OBJECTIF_MENSUEL_COMMERCIAL)} par défaut.
        </p>
        <div className="space-y-1.5">
          <Label htmlFor="target-amount">Objectif (FCFA)</Label>
          <Input
            id="target-amount"
            type="number"
            step={50_000}
            min={1}
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              if (error) setError(false);
            }}
            placeholder={String(OBJECTIF_MENSUEL_COMMERCIAL)}
            autoFocus
          />
          {error && (
            <p className="text-xs text-sirius-danger">
              Saisissez un montant supérieur à 0.
            </p>
          )}
        </div>
      </div>
      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>
          Annuler
        </Button>
        <Button onClick={handleSubmit}>Enregistrer</Button>
      </DialogFooter>
    </>
  );
}
