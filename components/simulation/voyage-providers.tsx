"use client";

/**
 * Registry of voyage insurers available in the simulator. Adding a new
 * static-tariff company is a single entry here + its own grid file +
 * (optionally) a form component — nothing else to touch, including the result
 * card (shared) and the main switch (reads this registry).
 *
 * Live-API insurers (Askia) still have their own flow and are NOT in this
 * registry; the main switch handles them separately.
 */

import type { ComponentType } from "react";
import type { VoyageQuote } from "@/lib/insurers/voyage";
import { AXA_VOYAGE_NOTES } from "@/lib/insurers/axa-voyage";
import { NSIA_VOYAGE_NOTES } from "@/lib/insurers/nsia-voyage";
import { AxaVoyageForm } from "@/components/simulation/axa-voyage-form";
import { NsiaVoyageForm } from "@/components/simulation/nsia-voyage-form";

export interface VoyageProvider {
  key: string;
  /** Shown in the insurer select. */
  selectLabel: string;
  /** Short hint shown next to the select. */
  hint: string;
  /** Shown above the quote (insurer brand + product). */
  resultTitle: string;
  /** Footnotes shown under the quote. */
  notes: readonly string[];
  Form: ComponentType<{ onQuote: (q: VoyageQuote) => void }>;
}

export const VOYAGE_PROVIDERS: VoyageProvider[] = [
  {
    key: "axa",
    selectLabel: "AXA Sénégal (grille)",
    hint: "Tarif Schengen par barème AXA",
    resultTitle: "AXA Sénégal — Assurance Voyage",
    notes: AXA_VOYAGE_NOTES,
    Form: AxaVoyageForm,
  },
  {
    key: "nsia",
    selectLabel: "NSIA Sénégal (grille)",
    hint: "Tarif par barème NSIA (âge appliqué)",
    resultTitle: "NSIA Sénégal — Assurance Voyage",
    notes: NSIA_VOYAGE_NOTES,
    Form: NsiaVoyageForm,
  },
];
