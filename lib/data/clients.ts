import { createClient } from "@/lib/supabase/client";
import {
  escapeSearch,
  looksLikePhone,
  phoneKey,
  type ClientType,
} from "@/lib/clients";
import {
  POLICY_COLS,
  mapPolicyRow,
  type PayrollPolicy,
  type PolicyRow,
} from "@/lib/data/payroll";

export interface CabinetClient {
  id: string;
  name: string;
  clientType: ClientType;
  phone: string | null;
  email: string | null;
  address: string | null;
  note: string | null;
  createdAt: string;
}

export interface ClientListItem extends CabinetClient {
  policyCount: number;
}

export interface ClientInput {
  name: string;
  clientType: ClientType;
  phone: string | null;
  email: string | null;
  address: string | null;
  note: string | null;
}

interface ClientRow {
  id: string;
  name: string;
  client_type: ClientType;
  phone: string | null;
  email: string | null;
  address: string | null;
  note: string | null;
  created_at: string;
}

interface ClientListRow extends ClientRow {
  policies: Array<{ count: number }> | null;
}

const CLIENT_COLS = "id,name,client_type,phone,email,address,note,created_at";

function mapClient(r: ClientRow): CabinetClient {
  return {
    id: r.id,
    name: r.name,
    clientType: r.client_type,
    phone: r.phone,
    email: r.email,
    address: r.address,
    note: r.note,
    createdAt: r.created_at,
  };
}

/** Raised when another client already has this phone number. */
export class DuplicateClientError extends Error {
  constructor(readonly existing: CabinetClient) {
    super(`Ce numéro est déjà celui de « ${existing.name} ».`);
    this.name = "DuplicateClientError";
  }
}

export const CLIENTS_PAGE_SIZE = 25;

/**
 * One page of clients, searched on the server (there are many): by name, or by
 * phone when the search looks like a number.
 */
export async function fetchClientsPage(
  query: string,
  page: number,
): Promise<{ items: ClientListItem[]; total: number }> {
  const from = page * CLIENTS_PAGE_SIZE;
  let request = createClient()
    .from("clients")
    .select(`${CLIENT_COLS},policies:payroll_policies(count)`, { count: "exact" })
    .order("name")
    .range(from, from + CLIENTS_PAGE_SIZE - 1);

  const text = query.trim();
  if (text) {
    if (looksLikePhone(text)) {
      request = request.like("phone_key", `%${text.replace(/\D/g, "")}%`);
    } else {
      request = request.ilike("name", `%${escapeSearch(text)}%`);
    }
  }

  const { data, error, count } = await request;
  if (error) throw error;
  const items = ((data ?? []) as unknown as ClientListRow[]).map((r) => ({
    ...mapClient(r),
    policyCount: r.policies?.[0]?.count ?? 0,
  }));
  return { items, total: count ?? items.length };
}

export async function fetchClient(id: string): Promise<CabinetClient | null> {
  const { data, error } = await createClient()
    .from("clients")
    .select(CLIENT_COLS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data ? mapClient(data as ClientRow) : null;
}

/** Another client with the same phone number, if any. */
async function findByPhone(
  key: string | null,
  exceptId?: string,
): Promise<CabinetClient | null> {
  if (!key) return null;
  let request = createClient()
    .from("clients")
    .select(CLIENT_COLS)
    .eq("phone_key", key)
    .limit(1);
  if (exceptId) request = request.neq("id", exceptId);
  const { data, error } = await request;
  if (error) throw error;
  return data && data.length > 0 ? mapClient(data[0] as ClientRow) : null;
}

function toRow(input: ClientInput) {
  return {
    name: input.name.trim(),
    client_type: input.clientType,
    phone: input.phone,
    phone_key: phoneKey(input.phone),
    email: input.email,
    address: input.address,
    note: input.note,
  };
}

/** Creates a client; refuses a phone number already used by another client. */
export async function insertClient(input: ClientInput): Promise<string> {
  const duplicate = await findByPhone(phoneKey(input.phone));
  if (duplicate) throw new DuplicateClientError(duplicate);
  const { data, error } = await createClient()
    .from("clients")
    .insert(toRow(input))
    .select("id")
    .single();
  if (error) throw error;
  return (data as { id: string }).id;
}

export async function updateClientRecord(
  id: string,
  input: ClientInput,
): Promise<void> {
  const duplicate = await findByPhone(phoneKey(input.phone), id);
  if (duplicate) throw new DuplicateClientError(duplicate);
  const { error } = await createClient()
    .from("clients")
    .update(toRow(input))
    .eq("id", id);
  if (error) throw error;
}

/** All the policies of one client, newest first. */
export async function fetchClientPolicies(
  clientId: string,
): Promise<PayrollPolicy[]> {
  const { data, error } = await createClient()
    .from("payroll_policies")
    .select(POLICY_COLS)
    .eq("client_id", clientId)
    .order("effective_date", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as PolicyRow[]).map(mapPolicyRow);
}
