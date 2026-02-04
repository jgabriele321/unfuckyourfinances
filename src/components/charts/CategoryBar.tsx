import ReactECharts from "echarts-for-react";
import type { EChartsOption } from "echarts";
import { formatCurrency } from "../../utils/format";
import type { CategoryRow } from "../../metrics/computeMetrics";

interface CategoryBarProps {
  data: CategoryRow[];
}

export default function CategoryBar({ data }: CategoryBarProps) {
  const categories = data.map((row) => row.category);
  const seriesThisMonth = data.map((row) => Number(row.thisMonth.toFixed(2)));
  const seriesAvg = data.map((row) => Number(row.avg12mo.toFixed(2)));

  const option: EChartsOption = {
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow" },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      formatter: (params: any) => {
        if (!Array.isArray(params)) return "";
        const lines = params.map((item) =>
          `${item.marker} ${item.seriesName}: ${formatCurrency(item.value as number)}`
        );
        return `${params[0]?.axisValue ?? ""}<br/>${lines.join("<br/>")}`;
      },
    },
    legend: {
      textStyle: { color: "#4a5a67" },
    },
    grid: { left: 16, right: 16, top: 32, bottom: 24, containLabel: true },
    xAxis: {
      type: "category",
      data: categories,
      axisLabel: {
        rotate: 30,
        color: "#4a5a67",
      },
      axisLine: { lineStyle: { color: "#d6cabb" } },
    },
    yAxis: {
      type: "value",
      axisLabel: {
        color: "#4a5a67",
      },
      splitLine: { lineStyle: { color: "#f0e7da" } },
    },
    series: [
      {
        name: "This month",
        type: "bar",
        data: seriesThisMonth,
        itemStyle: { color: "#1c242c" },
        barMaxWidth: 32,
      },
      {
        name: "12-mo avg",
        type: "bar",
        data: seriesAvg,
        itemStyle: { color: "#ffb84c" },
        barMaxWidth: 32,
      },
    ],
  };

  return <ReactECharts option={option} style={{ height: 300 }} />;
}
