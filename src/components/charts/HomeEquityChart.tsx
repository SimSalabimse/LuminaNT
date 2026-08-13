import { useMemo } from "react";
import ReactECharts from "echarts-for-react";
import type { EChartsOption } from "echarts";
import type { EquityPoint } from "@/types";
import { cn, formatNokPlain } from "@/lib/utils";
import { equityAxisBounds, fmt2 } from "@/lib/charts";

const GOLD = "#C9A227";
const PROFIT = "#3DDC97";
const LOSS = "#F07178";
const TICK = "#A8B6CA";
const MONO = "IBM Plex Mono, ui-monospace, monospace";

type Props = {
  points: EquityPoint[];
  baseline?: number;
  onDayClick?: (date: string) => void;
  className?: string;
};

export function HomeEquityChart({
  points,
  baseline,
  onDayClick,
  className,
}: Props) {
  const reduceMotion =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

  const option = useMemo<EChartsOption | null>(() => {
    if (!points.length) return null;

    const ys = points.map((p) => +Number(p.equity).toFixed(2));
    const bounds = equityAxisBounds(ys, ys, baseline);
    const longEra = points.length > 14;
    const animateMs = reduceMotion ? 0 : 400;

    return {
      animationDuration: animateMs,
      animationDurationUpdate: 0,
      animationEasing: "cubicOut",
      backgroundColor: "transparent",
      grid: {
        left: 48,
        right: 10,
        top: 10,
        bottom: longEra ? 36 : 22,
        containLabel: false,
      },
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(7,9,14,0.96)",
        borderColor: "rgba(201,162,39,0.35)",
        borderWidth: 1,
        textStyle: { color: "#EEF3FA", fontSize: 12, fontFamily: MONO },
        extraCssText: "border-radius:8px;padding:8px 10px;",
        confine: true,
        axisPointer: {
          type: "line",
          lineStyle: { color: "rgba(201,162,39,0.45)", type: "dashed" },
        },
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [params];
          const d = arr[0] as { dataIndex?: number };
          const pt = points[d?.dataIndex ?? -1];
          if (!pt) return "";
          const plColor = pt.pl >= 0 ? PROFIT : LOSS;
          const plSign = pt.pl > 0.005 ? "+" : "";
          return `<div style="font-family:${MONO}">
            <div style="margin-bottom:4px">${pt.date}</div>
            <div>Equity <b>${formatNokPlain(pt.equity)}</b></div>
            <div>Day P/L <b style="color:${plColor}">${plSign}${formatNokPlain(pt.pl)}</b></div>
          </div>`;
        },
      },
      xAxis: {
        type: "category",
        data: points.map((p) => p.date),
        boundaryGap: false,
        axisLabel: {
          color: TICK,
          fontSize: 11,
          fontFamily: MONO,
          hideOverlap: true,
          formatter: (v: string) => (v ? v.slice(5) : ""),
        },
        axisLine: { lineStyle: { color: "#1c2230" } },
        axisTick: { show: false },
      },
      yAxis: {
        type: "value",
        min: bounds.min,
        max: bounds.max,
        scale: false,
        splitNumber: 4,
        axisLabel: {
          color: TICK,
          fontSize: 11,
          fontFamily: MONO,
          formatter: (v: number) =>
            Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(1)}k` : fmt2(v),
        },
        splitLine: {
          lineStyle: { color: "rgba(28,34,48,0.95)", type: "dashed", width: 1 },
        },
        axisLine: { show: false },
      },
      dataZoom: longEra
        ? [
            { type: "inside", start: 0, end: 100 },
            {
              type: "slider",
              height: 14,
              bottom: 4,
              borderColor: "transparent",
              fillerColor: "rgba(201,162,39,0.12)",
              handleStyle: { color: GOLD },
              textStyle: { color: TICK, fontSize: 10, fontFamily: MONO },
            },
          ]
        : [],
      series: [
        {
          type: "line",
          data: ys,
          smooth: 0.08,
          showSymbol: points.length < 28,
          symbolSize: 5,
          lineStyle: {
            width: 2.8,
            color: GOLD,
            shadowBlur: 18,
            shadowColor: "rgba(201,162,39,0.65)",
          },
          itemStyle: { color: GOLD },
          areaStyle: {
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: "rgba(245,215,106,0.42)" },
                { offset: 0.45, color: "rgba(201,162,39,0.18)" },
                { offset: 1, color: "rgba(201,162,39,0)" },
              ],
            },
          },
          emphasis: { lineStyle: { width: 3.1, color: GOLD } },
        },
      ],
    };
  }, [points, baseline, reduceMotion]);

  const onEvents = useMemo(
    () => ({
      click: (params: { dataIndex?: number }) => {
        const pt = points[params.dataIndex ?? -1];
        if (pt?.date) onDayClick?.(pt.date);
      },
    }),
    [points, onDayClick]
  );

  if (!points.length || !option) {
    return (
      <div
        className={cn(
          "flex h-full min-h-0 items-center justify-center text-[12px] text-muted-foreground",
          className
        )}
      >
        No settled P/L yet
      </div>
    );
  }

  return (
    <div className={cn("h-full min-h-0 w-full", className)}>
      <ReactECharts
        option={option}
        style={{ height: "100%", width: "100%" }}
        opts={{ renderer: "canvas" }}
        onEvents={onEvents}
        notMerge
      />
    </div>
  );
}
