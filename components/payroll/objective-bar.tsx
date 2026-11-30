import { attainment } from "@/lib/data/performance";
import { cn } from "@/lib/utils";

/** 1 500 000 -> "1,5 M", 500 000 -> "500 K" (the unit is shown once, elsewhere). */
export function shortAmount(amount: number): string {
  if (amount >= 1_000_000) {
    return `${(amount / 1_000_000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} M`;
  }
  if (amount >= 1_000) return `${Math.round(amount / 1_000)} K`;
  return String(Math.round(amount));
}

/** Percentage and progress bar toward an objective (the bar stops at 100 %). */
export function ObjectiveBar({
  production,
  target,
}: {
  production: number;
  target: number;
}) {
  const pct = attainment(production, target);
  const reached = pct >= 100;
  return (
    <div className="min-w-[150px] space-y-1">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span
          className={cn(
            "font-semibold",
            reached ? "text-sirius-success" : "text-sirius-gold",
          )}
        >
          {pct} %
        </span>
        <span className="text-muted-foreground">
          {shortAmount(production)} / {shortAmount(target)}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
        <div
          className={cn(
            "h-full rounded-full",
            reached ? "bg-sirius-success" : "bg-sirius-gold",
          )}
          style={{ width: `${Math.min(100, pct)}%` }}
        />
      </div>
    </div>
  );
}
