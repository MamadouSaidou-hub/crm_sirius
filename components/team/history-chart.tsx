"use client";

import { memo } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { MonthResult } from "@/lib/data/team";
import { periodLabel } from "@/lib/date";
import { formatFCFACompact } from "@/lib/utils";
import {
  AXIS_PROPS,
  CHART_COLORS,
  ChartTooltip,
} from "@/components/dashboard/chart-common";

function shortMonth(period: string): string {
  return periodLabel(period).split(" ")[0].slice(0, 4);
}

/** Six months of production (bars) against the objective (line). */
function HistoryChartImpl({ data }: { data: MonthResult[] }) {
  const rows = data.map((m) => ({
    month: shortMonth(m.period),
    production: Math.round(m.production),
    objectif: Math.round(m.target),
  }));

  return (
    <ResponsiveContainer width="100%" height={240}>
      <ComposedChart data={rows} margin={{ top: 8, right: 16, bottom: 4, left: 8 }}>
        <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
        <XAxis dataKey="month" {...AXIS_PROPS} axisLine={false} />
        <YAxis
          {...AXIS_PROPS}
          axisLine={false}
          width={56}
          tickFormatter={(v: number) => formatFCFACompact(v)}
        />
        <Tooltip
          cursor={{ fill: CHART_COLORS.grid, opacity: 0.3 }}
          content={<ChartTooltip formatter={formatFCFACompact} />}
        />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar
          dataKey="production"
          name="Production"
          fill={CHART_COLORS.teal}
          radius={[4, 4, 0, 0]}
        />
        <Line
          type="monotone"
          dataKey="objectif"
          name="Objectif"
          stroke={CHART_COLORS.gold}
          strokeWidth={2}
          dot={{ r: 3 }}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export const HistoryChart = memo(HistoryChartImpl);
