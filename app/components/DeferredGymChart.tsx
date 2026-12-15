"use client";

import dynamic from "next/dynamic";
import { GymChartFrame, GymPlotSkeleton } from "./GymChartFrame";
import type { ChartReading } from "@/lib/chart-readings";
import type { TrendSlot } from "@/lib/fetchData";

const Chart = dynamic(() => import("@/app/components/Chart"), {
  ssr: false,
  loading: GymPlotSkeleton,
});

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
