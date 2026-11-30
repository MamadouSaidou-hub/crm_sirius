/**
 * Pure helpers for the cabinet's clients: phone keys (to search and to spot
 * duplicates) and the client types. DB-free.
 */

export type ClientType = "particulier" | "societe" | "flotte";

export const CLIENT_TYPE_LABELS: Record<ClientType, string> = {
  particulier: "Particulier",
  societe: "Société",
  flotte: "Flotte",
};

/**
 * The last 9 digits of a phone number, so "+221 77 531 43 38", "00221775314338"
 * and "77 531 43 38" all give the same key. Returns null when the number is too
 * short to identify anyone.
 */
export function phoneKey(phone: string | null | undefined): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits.length >= 7 ? digits.slice(-9) : null;
}

/** Search text that looks like a phone number (digits, spaces, +, dashes). */
export function looksLikePhone(query: string): boolean {
  return /^[+\d][\d\s.+-]{2,}$/.test(query.trim());
}

/**
 * Escapes the characters that mean something in a PostgREST `ilike` filter
 * (and in `or(...)` lists), so a search for "100%" or "a,b" stays a plain text
 * search.
 */
export function escapeSearch(query: string): string {
  return query
    .trim()
    .replace(/[\\%_]/g, (c) => `\\${c}`)
    .replace(/[,()]/g, " ");
}
