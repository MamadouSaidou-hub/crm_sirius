/**
 * Shared contract every static-tariff-grid voyage insurer (AXA, NSIA, and any
 * future one) prices into. One quote shape means one result component and one
 * company registry — adding an insurer never touches either.
 */

export interface VoyageQuoteLine {
  /** Stable key for the line (age band, age tier, or "traveler" for a flat price). */
  key: string;
  label: string;
  count: number;
  unitTtc: number;
  subtotal: number;
}

/** Cost breakdown (prime nette / accessoires / taxes), when the insurer separates them. */
export interface VoyageQuoteBreakdown {
  totalPn: number;
  totalCout: number;
  totalTaxe: number;
}

export interface VoyageQuote {
  /** e.g. "Zone 1 · 1 à 15 jours" — shown under the insurer's name. */
  subtitle: string;
  lines: VoyageQuoteLine[];
  travelers: number;
  totalTtc: number;
  /** Only set when the insurer's grid separates nette/accessoires/taxes (e.g. AXA). */
  breakdown?: VoyageQuoteBreakdown;
}
