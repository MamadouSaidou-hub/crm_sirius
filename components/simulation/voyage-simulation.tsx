"use client";

import { useState } from "react";
import type { VoyageQuote } from "@/lib/insurers/voyage";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AskiaProductSimulation } from "@/components/simulation/askia-product-simulation";
import { VOYAGE_PROVIDERS } from "@/components/simulation/voyage-providers";
import { VoyageQuoteResult } from "@/components/simulation/voyage-quote-result";

/**
 * Voyage flow with an insurer switch. Askia keeps its live-API component;
 * every static-tariff insurer is driven by `VOYAGE_PROVIDERS` — adding one
 * means adding one entry there, not touching this file.
 */
const ASKIA_KEY = "askia";
const ASKIA_HINT = "Tarif calculé via l'API Askia";

export function VoyageSimulation() {
  const [company, setCompany] = useState<string>(ASKIA_KEY);
  const [quote, setQuote] = useState<VoyageQuote | null>(null);

  const provider = VOYAGE_PROVIDERS.find((p) => p.key === company);
  const hint = provider?.hint ?? ASKIA_HINT;

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:gap-4">
          <Label className="shrink-0">Compagnie</Label>
          <Select
            value={company}
            onValueChange={(v) => {
              setCompany(v);
              setQuote(null);
            }}
          >
            <SelectTrigger className="sm:w-72">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ASKIA_KEY}>Askia Assurances (en ligne)</SelectItem>
              {VOYAGE_PROVIDERS.map((p) => (
                <SelectItem key={p.key} value={p.key}>
                  {p.selectLabel}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground sm:ml-auto">{hint}</p>
        </CardContent>
      </Card>

      {company === ASKIA_KEY && <AskiaProductSimulation product="voyage" />}

      {provider && (
        <>
          <provider.Form onQuote={setQuote} />
          {quote && (
            <VoyageQuoteResult
              title={provider.resultTitle}
              quote={quote}
              notes={provider.notes}
            />
          )}
        </>
      )}
    </div>
  );
}
