import ReactECharts from "echarts-for-react";
import type { EChartsOption } from "echarts";
import { formatCurrency } from "../../utils/format";

interface MerchantDatum {
  merchant: string;
  spend: number;
}

interface TopMerchantsBarProps {
  data: MerchantDatum[];
}

export default function TopMerchantsBar({ data }: TopMerchantsBarProps) {
  const sorted = data.slice().sort((a, b) => b.spend - a.spend).slice(0, 10);
  const categories = sorted.map((item) => item.merchant).reverse();
  const values = sorted.map((item) => Number(item.spend.toFixed(2))).reverse();

  const option: EChartsOption = {
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow" },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      formatter: (params: any) => {
        if (!Array.isArray(params) || !params.length) return "";
        const value = params[0].value as number;
        return `${params[0].axisValue ?? ""}: ${formatCurrency(value)}`;
      },
    },
    grid: { left: 16, right: 16, top: 12, bottom: 16, containLabel: true },
    xAxis: {
      type: "value",
      axisLabel: { color: "#4a5a67" },
      splitLine: { lineStyle: { color: "#f0e7da" } },
    },
    yAxis: {
      type: "category",
      data: categories,
      axisLabel: { color: "#4a5a67" },
      axisLine: { lineStyle: { color: "#d6cabb" } },
    },
    series: [
      {
        type: "bar",
        data: values,
        barMaxWidth: 24,
        itemStyle: { color: "#e36f5a" },
      },
    ],
  };

  if (!sorted.length) {
    return <div>No merchant spend yet.</div>;
  }

  return <ReactECharts option={option} style={{ height: 280 }} />;
}
