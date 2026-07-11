/**
 * Radar Chart Component
 * Multi-dimensional data visualization for comparing metrics
 */

import {
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  ResponsiveContainer,
  Tooltip,
  Legend,
} from "recharts";

interface RadarData {
  subject: string;
  value: number;
  fullMark?: number;
}

interface RadarChartComponentProps {
  data: RadarData[];
  title?: string;
  color?: string;
  fillOpacity?: number;
}

export default function RadarChartComponent({
  data,
  title,
  color = "#0C9AE2",
  fillOpacity = 0.3,
}: RadarChartComponentProps) {
  return (
    <div className="rounded-2xl p-6 overflow-hidden neu-card">
      {title && (
        <h3 className="text-lg font-bold text-[#3d4468] mb-4 truncate">{title}</h3>
      )}
      <div className="h-72 overflow-hidden">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart cx="50%" cy="50%" outerRadius="70%" data={data}>
            <PolarGrid
              stroke="#bec3cf"
              strokeOpacity={0.1}
              gridType="polygon"
            />
            <PolarAngleAxis
              dataKey="subject"
              tick={{ fill: "#3d4468", fontSize: 12, opacity: 0.7 }}
            />
            <PolarRadiusAxis
              angle={90}
              domain={[0, 100]}
              tick={{ fill: "#3d4468", fontSize: 10, opacity: 0.5 }}
              axisLine={false}
            />
            <Radar
              name="Value"
              dataKey="value"
              stroke={color}
              fill={color}
              fillOpacity={fillOpacity}
              strokeWidth={2}
              animationDuration={1500}
              animationEasing="ease-out"
              dot={{
                r: 4,
                fill: color,
                stroke: "#e0e5ec",
                strokeWidth: 2,
              }}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "#e0e5ec",
                border: "1px solid rgba(190, 195, 207, 0.6)",
                borderRadius: "12px",
                color: "#3d4468",
                boxShadow: "6px 6px 14px #bec3cf, -6px -6px 14px #edf0f4",
                fontSize: 12,
              }}
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
