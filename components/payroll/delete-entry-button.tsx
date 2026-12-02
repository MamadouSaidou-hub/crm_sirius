"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { writeErrorMessage } from "@/lib/data/errors";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface DeleteEntryButtonProps {
  /** Name shown in the confirmation (the client). */
  label: string;
  /** "le contrat" / "la police", used in the sentence. */
  kind: string;
  onConfirm: () => Promise<void>;
}

/** A trash button that asks for confirmation before deleting an entry. */
export function DeleteEntryButton({ label, kind, onConfirm }: DeleteEntryButtonProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
      toast.success("Supprimé");
      setOpen(false);
    } catch (error) {
      toast.error(
        writeErrorMessage(error, "Suppression impossible. Vérifiez vos droits."),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button
        size="icon"
        variant="ghost"
        className="h-7 w-7 text-muted-foreground hover:text-sirius-danger"
        aria-label={`Supprimer ${kind} ${label}`}
        onClick={() => setOpen(true)}
      >
        <Trash2 className="h-4 w-4" />
      </Button>
      <Dialog open={open} onOpenChange={(value) => !busy && setOpen(value)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Supprimer {kind} ?</DialogTitle>
            <DialogDescription>
              {label} sera supprimé définitivement, avec ses versements. Cette
              action est tracée dans le journal d&apos;audit et ne peut pas être
              annulée.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>
              Annuler
            </Button>
            <Button variant="destructive" onClick={handleConfirm} disabled={busy}>
              Supprimer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
