import ReactECharts from "echarts-for-react";
import type { EChartsOption } from "echarts";
import { formatCurrency } from "../../utils/format";

interface DailySpendLineProps {
  data: Array<{ date: string; spend: number }>;
}

export default function DailySpendLine({ data }: DailySpendLineProps) {
  const dates = data.map((item) => item.date.slice(5));
  const values = data.map((item) => Number(item.spend.toFixed(2)));

  const option: EChartsOption = {
    tooltip: {
      trigger: "axis",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      formatter: (params: any) => {
        if (!Array.isArray(params) || !params.length) return "";
        const value = params[0].value as number;
        return `${params[0].axisValue ?? ""}: ${formatCurrency(value)}`;
      },
    },
    grid: { left: 16, right: 16, top: 16, bottom: 24, containLabel: true },
    xAxis: {
      type: "category",
      data: dates,
      axisLabel: { color: "#4a5a67" },
      axisLine: { lineStyle: { color: "#d6cabb" } },
    },
    yAxis: {
      type: "value",
      axisLabel: { color: "#4a5a67" },
      splitLine: { lineStyle: { color: "#f0e7da" } },
    },
    series: [
      {
        type: "line",
        data: values,
        smooth: true,
        lineStyle: { color: "#3b7b7a", width: 3 },
        itemStyle: { color: "#3b7b7a" },
        areaStyle: { color: "rgba(59, 123, 122, 0.15)" },
      },
    ],
  };

  return <ReactECharts option={option} style={{ height: 240 }} />;
}
