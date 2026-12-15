"use client";

import Chart from "./Chart";
import { GymChartFrame } from "./GymChartFrame";
import type { ChartReading } from "@/lib/chart-readings";
import type { TrendSlot } from "@/lib/fetchData";

type DeferredGymChartProps = {
  data: ChartReading[];
  trendData?: TrendSlot[];
  description?: string;
  emptyMessage?: string;
  insight?: string | null;
  live?: boolean;
  quietWindow?: { start: string; end: string } | null;
};

export default function DeferredGymChart(props: DeferredGymChartProps) {
  const { insight, ...chartProps } = props;
  return (
    <GymChartFrame description={props.description} insight={insight}>
      <Chart {...chartProps} />
    </GymChartFrame>
  );
}
