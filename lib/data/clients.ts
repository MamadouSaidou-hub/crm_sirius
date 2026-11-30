import { createClient } from "@/lib/supabase/client";
import {
  escapeSearch,
  looksLikePhone,
  phoneKey,
  type ClientType,
} from "@/lib/clients";
import { addDaysIso, todayIso } from "@/lib/portfolio";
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
  /** End date of the client's latest policy. */
  lastExpiry: string | null;
  /** The nearest end date still to come. */
  nextExpiry: string | null;
  /** Covered today by at least one running policy. */
  covered: boolean;
}

export type CoverageFilter = "all" | "active" | "expiring" | "inactive";
export type ClientSort = "name" | "recent" | "expiry";

export interface ClientsQuery {
  query: string;
  page: number;
  type: ClientType | "all";
  coverage: CoverageFilter;
  sort: ClientSort;
}

export interface ClientStats {
  total: number;
  covered: number;
  expiringSoon: number;
  uncovered: number;
}

/** Renewal window, in days. */
export const RENEWAL_WINDOW_DAYS = 30;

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
  policy_count: number | string;
  last_expiry: string | null;
  next_expiry: string | null;
  covered: boolean;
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

/** Clients whose policies carry this registration number or reference. */
async function clientIdsByReference(text: string): Promise<string[]> {
  const { data, error } = await createClient()
    .from("payroll_policies")
    .select("client_id")
    .ilike("reference", `%${escapeSearch(text)}%`)
    .not("client_id", "is", null)
    .limit(50);
  if (error) throw error;
  return [
    ...new Set(
      ((data ?? []) as Array<{ client_id: string | null }>).flatMap((r) =>
        r.client_id ? [r.client_id] : [],
      ),
    ),
  ];
}

const OVERVIEW_COLS = `${CLIENT_COLS},policy_count,last_expiry,next_expiry,covered`;

/**
 * One page of clients, filtered and sorted on the server (there are many):
 * search by name, phone or a policy's registration number; filter by type and
 * by coverage; sort by name, recency or nearest renewal.
 */
export async function fetchClientsPage(
  params: ClientsQuery,
): Promise<{ items: ClientListItem[]; total: number }> {
  const today = todayIso();
  const from = params.page * CLIENTS_PAGE_SIZE;
  let request = createClient()
    .from("client_overview")
    .select(OVERVIEW_COLS, { count: "exact" })
    .range(from, from + CLIENTS_PAGE_SIZE - 1);

  const text = params.query.trim();
  if (text) {
    if (looksLikePhone(text)) {
      request = request.like("phone_key", `%${text.replace(/D/g, "")}%`);
    } else {
      const ids = await clientIdsByReference(text);
      const pattern = `%${escapeSearch(text)}%`;
      request =
        ids.length > 0
          ? request.or(`name.ilike.${pattern},id.in.(${ids.join(",")})`)
          : request.ilike("name", pattern);
    }
  }

  if (params.type !== "all") request = request.eq("client_type", params.type);
  if (params.coverage === "active") request = request.eq("covered", true);
  if (params.coverage === "inactive") request = request.eq("covered", false);
  if (params.coverage === "expiring") {
    request = request
      .gte("next_expiry", today)
      .lte("next_expiry", addDaysIso(today, RENEWAL_WINDOW_DAYS));
  }

  if (params.sort === "recent") {
    request = request.order("created_at", { ascending: false });
  } else if (params.sort === "expiry") {
    request = request
      .order("next_expiry", { ascending: true, nullsFirst: false })
      .order("name");
  } else {
    request = request.order("name");
  }

  const { data, error, count } = await request;
  if (error) throw error;
  const items = ((data ?? []) as unknown as ClientListRow[]).map((r) => ({
    ...mapClient(r),
    policyCount: Number(r.policy_count),
    lastExpiry: r.last_expiry,
    nextExpiry: r.next_expiry,
    covered: r.covered,
  }));
  return { items, total: count ?? items.length };
}

/** The four counters shown above the client list. */
export async function fetchClientStats(): Promise<ClientStats> {
  const today = todayIso();
  const head = () =>
    createClient()
      .from("client_overview")
      .select("id", { count: "exact", head: true });
  const [total, covered, expiring, uncovered] = await Promise.all([
    head(),
    head().eq("covered", true),
    head()
      .gte("next_expiry", today)
      .lte("next_expiry", addDaysIso(today, RENEWAL_WINDOW_DAYS)),
    head().eq("covered", false),
  ]);
  for (const result of [total, covered, expiring, uncovered]) {
    if (result.error) throw result.error;
  }
  return {
    total: total.count ?? 0,
    covered: covered.count ?? 0,
    expiringSoon: expiring.count ?? 0,
    uncovered: uncovered.count ?? 0,
  };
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
