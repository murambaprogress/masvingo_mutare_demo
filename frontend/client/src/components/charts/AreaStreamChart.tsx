/**
 * Area Stream Chart Component
 * Stacked area chart for time series data
 */

import {
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
  CartesianGrid,
} from "recharts";

interface StreamData {
  name: string;
  [key: string]: string | number;
}

interface AreaStreamChartProps {
  data: StreamData[];
  series: {
    key: string;
    color: string;
    name: string;
    type?: 'area' | 'line';
    yAxisId?: 'left' | 'right';
  }[];
  title?: string;
}

export default function AreaStreamChart({
  data,
  series,
  title,
}: AreaStreamChartProps) {
  const normalizedSeries = series.map((s) => ({
    ...s,
    type: s.type ?? 'area',
    yAxisId: s.yAxisId ?? 'left',
  }));

  const areaSeries = normalizedSeries.filter((s) => s.type === 'area');
  const lineSeries = normalizedSeries.filter((s) => s.type === 'line');
  const hasRightAxis = normalizedSeries.some((s) => s.yAxisId === 'right');

  return (
    <div className="rounded-2xl p-6 overflow-hidden neu-card">
      {title && (
        <h3 className="text-lg font-bold text-[#3d4468] mb-4 truncate">{title}</h3>
      )}
      <div className="h-64 overflow-hidden">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
            <defs>
              {areaSeries.map((s, i) => (
                <linearGradient key={i} id={`gradient-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={s.color} stopOpacity={0.8} />
                  <stop offset="95%" stopColor={s.color} stopOpacity={0.1} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#bec3cf" strokeOpacity={0.1} />
            <XAxis
              dataKey="name"
              tick={{ fill: "#3d4468", fontSize: 12, opacity: 0.6 }}
              axisLine={{ stroke: "#bec3cf", strokeOpacity: 0.1 }}
              tickLine={false}
            />
            <YAxis
              yAxisId="left"
              tick={{ fill: "#3d4468", fontSize: 12, opacity: 0.6 }}
              axisLine={{ stroke: "#bec3cf", strokeOpacity: 0.1 }}
              tickLine={false}
            />
            {hasRightAxis && (
              <YAxis
                yAxisId="right"
                orientation="right"
                tick={{ fill: "#3d4468", fontSize: 12, opacity: 0.6 }}
                axisLine={{ stroke: "#bec3cf", strokeOpacity: 0.1 }}
                tickLine={false}
              />
            )}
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
            {areaSeries.map((s, i) => (
              <Area
                key={i}
                type="monotone"
                dataKey={s.key}
                stackId="1"
                yAxisId={s.yAxisId}
                stroke={s.color}
                fill={`url(#gradient-${s.key})`}
                strokeWidth={2}
                animationDuration={2000}
              />
            ))}
            {lineSeries.map((s, i) => (
              <Line
                key={i}
                type="monotone"
                dataKey={s.key}
                yAxisId={s.yAxisId}
                stroke={s.color}
                strokeWidth={3}
                dot={false}
                activeDot={{ r: 4 }}
                animationDuration={2000}
              />
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {/* Legend */}
      <div className="flex flex-wrap justify-center gap-4 mt-4">
        {normalizedSeries.map((s, i) => (
          <div key={i} className="flex items-center gap-2">
            <div
              className="w-3 h-3 rounded-full"
              style={{ backgroundColor: s.color }}
            />
            <span className="text-sm text-[#6c7293]">{s.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
