import ReactECharts from "echarts-for-react";
import type { EChartsOption } from "echarts";
import { formatCurrency } from "../../utils/format";
import type { CategoryRow } from "../../metrics/computeMetrics";

interface CategoryDonutProps {
  data: CategoryRow[];
}

export default function CategoryDonut({ data }: CategoryDonutProps) {
  const seriesData = data
    .filter((row) => row.thisMonth > 0)
    .map((row) => ({
      name: row.category,
      value: Number(row.thisMonth.toFixed(2)),
    }));

  const option: EChartsOption = {
    tooltip: {
      trigger: "item",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      formatter: (params: any) => {
        const value = Array.isArray(params.value)
          ? params.value[1]
          : (params.value as number);
        return `${params.name}: ${formatCurrency(value)}`;
      },
    },
    legend: {
      bottom: 0,
      textStyle: { color: "#4a5a67" },
    },
    series: [
      {
        type: "pie",
        radius: ["50%", "78%"],
        avoidLabelOverlap: true,
        label: {
          show: false,
        },
        emphasis: {
          label: {
            show: true,
            fontSize: 14,
            fontWeight: 700,
            formatter: "{b}",
          },
        },
        data: seriesData,
        color: [
          "#1c242c",
          "#ffb84c",
          "#e36f5a",
          "#3b7b7a",
          "#5c6fda",
          "#a451c9",
          "#6c8d5c",
          "#d67f2a",
          "#9d9d9d",
        ],
      },
    ],
  };

  if (!seriesData.length) {
    return <div>No category spend yet.</div>;
  }

  return <ReactECharts option={option} style={{ height: 260 }} />;
}
