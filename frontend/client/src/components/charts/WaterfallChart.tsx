/**
 * Waterfall Chart Component
 * Shows cumulative effect of sequential positive/negative values
 */

import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, Cell, ReferenceLine } from "recharts";

interface WaterfallData {
  name: string;
  value: number;
  isTotal?: boolean;
}

interface WaterfallChartProps {
  data: WaterfallData[];
  title?: string;
}

export default function WaterfallChart({ data, title }: WaterfallChartProps) {
  // Calculate cumulative values for waterfall effect
  let cumulative = 0;
  const processedData = data.map((item, index) => {
    if (item.isTotal) {
      return {
        ...item,
        start: 0,
        end: cumulative,
        fill: "var(--color-chart-1)",
      };
    }
    const start = cumulative;
    cumulative += item.value;
    return {
      ...item,
      start: Math.min(start, cumulative),
      end: Math.max(start, cumulative),
      fill: item.value >= 0 ? "var(--color-accent)" : "var(--destructive)",
    };
  });

  return (
    <div className="azora-card p-6 overflow-hidden">
      {title && (
        <h3 className="text-lg font-bold mb-4 truncate" style={{ color: 'var(--color-card-foreground)' }}>{title}</h3>
      )}
      <div className="h-64 overflow-hidden">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={processedData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
            <XAxis
              dataKey="name"
              tick={{ fill: 'var(--color-muted-foreground)', fontSize: 12, opacity: 0.8 }}
              axisLine={{ stroke: 'var(--color-card-foreground)', strokeOpacity: 0.08 }}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: 'var(--color-muted-foreground)', fontSize: 12, opacity: 0.8 }}
              axisLine={{ stroke: 'var(--color-card-foreground)', strokeOpacity: 0.08 }}
              tickLine={false}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: 'var(--color-sidebar)',
                border: '1px solid var(--primary)',
                borderRadius: "12px",
                color: 'var(--color-card-foreground)'
              }}
              formatter={(value: number, name: string, props: any) => [
                `${props.payload.value >= 0 ? "+" : ""}${props.payload.value}`,
                "Change"
              ]}
            />
            <ReferenceLine y={0} stroke="var(--color-card-foreground)" strokeOpacity={0.12} />
            {/* Invisible bar for positioning */}
            <Bar dataKey="start" stackId="stack" fill="transparent" />
            {/* Visible bar showing the value */}
            <Bar dataKey={(d) => d.end - d.start} stackId="stack" radius={[4, 4, 0, 0]} animationDuration={1500}>
              {processedData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.fill} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      {/* Legend */}
      <div className="flex justify-center gap-6 mt-4">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded" style={{ backgroundColor: 'var(--color-accent)' }} />
          <span className="text-sm" style={{ color: 'var(--color-muted-foreground)' }}>Increase</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded" style={{ backgroundColor: 'var(--destructive)' }} />
          <span className="text-sm" style={{ color: 'var(--color-muted-foreground)' }}>Decrease</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded" style={{ backgroundColor: 'var(--color-chart-1)' }} />
          <span className="text-sm" style={{ color: 'var(--color-muted-foreground)' }}>Total</span>
        </div>
      </div>
    </div>
  );
}
