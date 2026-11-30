"use client";

import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { CLIENT_TYPE_LABELS, type ClientType } from "@/lib/clients";
import {
  DuplicateClientError,
  insertClient,
  updateClientRecord,
  type CabinetClient,
} from "@/lib/data/clients";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const schema = z.object({
  name: z.string().trim().min(2, "Nom requis (2 caractères minimum)").max(120),
  email: z
    .string()
    .trim()
    .max(254)
    .refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Email invalide"),
  phone: z.string().trim().max(32),
  address: z.string().trim().max(200),
  note: z.string().trim().max(1000),
});

interface ClientFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Present = edit this client; absent = create a new one. */
  client?: CabinetClient;
  /** Called with the client's id once saved. */
  onSaved: (id: string) => void;
}

/** Empty text becomes null so the database stores "nothing", not "". */
const orNull = (value: string): string | null => (value.trim() === "" ? null : value.trim());

export function ClientFormDialog({
  open,
  onOpenChange,
  client,
  onSaved,
}: ClientFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        {/* Mounted only while open: the form starts fresh each time. */}
        <ClientForm
          client={client}
          onClose={() => onOpenChange(false)}
          onSaved={onSaved}
        />
      </DialogContent>
    </Dialog>
  );
}

function ClientForm({
  client,
  onClose,
  onSaved,
}: {
  client?: CabinetClient;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const [name, setName] = useState(client?.name ?? "");
  const [clientType, setClientType] = useState<ClientType>(
    client?.clientType ?? "particulier",
  );
  const [phone, setPhone] = useState(client?.phone ?? "");
  const [email, setEmail] = useState(client?.email ?? "");
  const [address, setAddress] = useState(client?.address ?? "");
  const [note, setNote] = useState(client?.note ?? "");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    const parsed = schema.safeParse({ name, email, phone, address, note });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Données invalides");
      return;
    }
    const input = {
      name: parsed.data.name,
      clientType,
      phone: orNull(parsed.data.phone),
      email: orNull(parsed.data.email),
      address: orNull(parsed.data.address),
      note: orNull(parsed.data.note),
    };
    setSaving(true);
    try {
      let id: string;
      if (client) {
        await updateClientRecord(client.id, input);
        id = client.id;
        toast.success("Client mis à jour");
      } else {
        id = await insertClient(input);
        toast.success("Client créé");
      }
      onClose();
      onSaved(id);
    } catch (error) {
      toast.error(
        error instanceof DuplicateClientError
          ? error.message
          : "Enregistrement impossible. Vérifiez vos droits et réessayez.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
        <DialogHeader>
          <DialogTitle>{client ? "Modifier le client" : "Nouveau client"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="cl-name">Nom *</Label>
            <Input
              id="cl-name"
              value={name}
              maxLength={120}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select
                value={clientType}
                onValueChange={(v) => setClientType(v as ClientType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(CLIENT_TYPE_LABELS) as ClientType[]).map((t) => (
                    <SelectItem key={t} value={t}>
                      {CLIENT_TYPE_LABELS[t]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cl-phone">Téléphone</Label>
              <Input
                id="cl-phone"
                type="tel"
                inputMode="tel"
                value={phone}
                maxLength={32}
                placeholder="+221 77 000 00 00"
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cl-email">Email</Label>
            <Input
              id="cl-email"
              type="email"
              value={email}
              maxLength={254}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cl-address">Adresse</Label>
            <Input
              id="cl-address"
              value={address}
              maxLength={200}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cl-note">Note</Label>
            <Textarea
              id="cl-note"
              value={note}
              maxLength={1000}
              rows={3}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button onClick={handleSubmit} disabled={saving}>
            Enregistrer
          </Button>
        </DialogFooter>
    </>
  );
}
