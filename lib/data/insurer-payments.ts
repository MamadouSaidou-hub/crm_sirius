/**
 * Insurer payments: what each compagnie actually sent the cabinet for a month.
 * Read and upsert; RLS limits writes to the direction and the gestionnaire.
 */

import { createClient } from "@/lib/supabase/client";

export interface InsurerPayment {
  id: string;
  insurerId: string;
  period: string;
  amountReceived: number;
  receivedAt: string | null;
  note: string | null;
}

interface InsurerPaymentRow {
  id: string;
  insurer_id: string;
  period: string;
  amount_received: number;
  received_at: string | null;
  note: string | null;
}

function mapRow(r: InsurerPaymentRow): InsurerPayment {
  return {
    id: r.id,
    insurerId: r.insurer_id,
    period: r.period,
    amountReceived: Number(r.amount_received),
    receivedAt: r.received_at,
    note: r.note,
  };
}

export async function fetchInsurerPayments(period: string): Promise<InsurerPayment[]> {
  const { data, error } = await createClient()
    .from("insurer_payments")
    .select("id,insurer_id,period,amount_received,received_at,note")
    .eq("period", period);
  if (error) throw error;
  return ((data ?? []) as InsurerPaymentRow[]).map(mapRow);
}

export interface InsurerPaymentInputRow {
  insurerId: string;
  period: string;
  amountReceived: number;
  receivedAt: string | null;
  note: string | null;
}

/** Inserts or updates the payment for one (insurer, period). */
export async function saveInsurerPayment(input: InsurerPaymentInputRow): Promise<void> {
  const { error } = await createClient()
    .from("insurer_payments")
    .upsert(
      {
        insurer_id: input.insurerId,
        period: input.period,
        amount_received: input.amountReceived,
        received_at: input.receivedAt,
        note: input.note,
      },
      { onConflict: "insurer_id,period" },
    );
  if (error) throw error;
}

export async function deleteInsurerPayment(id: string): Promise<void> {
  const { error } = await createClient().from("insurer_payments").delete().eq("id", id);
  if (error) throw error;
}
