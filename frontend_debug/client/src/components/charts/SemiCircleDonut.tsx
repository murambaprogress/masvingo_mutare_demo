/**
 * Semi Circle Donut Chart Component
 * Half-circle gauge for percentage visualization
 */

import { PieChart, Pie, Cell, ResponsiveContainer } from "recharts";

interface SemiCircleDonutProps {
  value: number;
  max?: number;
  title?: string;
  label?: string;
  colors?: string[];
}

export default function SemiCircleDonut({
  value,
  max = 100,
  title,
  label,
  colors = ["var(--color-chart-1)", "var(--color-chart-2)", "var(--color-chart-3)"],
}: SemiCircleDonutProps) {
  const percentage = (value / max) * 100;
  const remaining = 100 - percentage;

  const data = [
    { name: "Used", value: percentage },
    { name: "Remaining", value: remaining },
    { name: "Hidden", value: 100 }, // This creates the semi-circle effect
  ];

  return (
    <div className="azora-card p-6 overflow-hidden">
      {title && (
        <h3 className="text-lg font-bold mb-4 text-center truncate" style={{ color: 'var(--color-card-foreground)' }}>{title}</h3>
      )}
      <div className="relative h-40 mb-4">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="85%"
              startAngle={180}
              endAngle={0}
              innerRadius={60}
              outerRadius={90}
              paddingAngle={0}
              dataKey="value"
              animationDuration={1500}
              animationBegin={0}
            >
              <Cell fill={`url(#semiGradient)`} />
              <Cell fill={colors[2]} />
              <Cell fill="transparent" />
            </Pie>
            <defs>
              <linearGradient id="semiGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor={colors[0]} />
                <stop offset="100%" stopColor={colors[1]} />
              </linearGradient>
            </defs>
          </PieChart>
        </ResponsiveContainer>
      </div>
      {/* Center content - moved outside the chart container */}
      <div className="text-center -mt-8 mb-4">
        <p className="text-3xl font-bold" style={{ color: 'var(--color-chart-1)' }}>
          {percentage.toFixed(0)}%
        </p>
        {label && <p className="text-sm truncate" style={{ color: 'var(--color-muted-foreground)' }}>{label}</p>}
      </div>
      {/* Stats below */}
      <div className="flex justify-between px-4 gap-2">
        <div className="text-center min-w-0 flex-1">
          <p className="text-lg font-semibold truncate" style={{ color: 'var(--color-chart-1)' }}>{value}</p>
          <p className="text-xs truncate" style={{ color: 'var(--color-muted-foreground)' }}>Used</p>
        </div>
        <div className="text-center min-w-0 flex-1">
          <p className="text-lg font-semibold truncate" style={{ color: 'var(--color-card-foreground)' }}>{max - value}</p>
          <p className="text-xs truncate" style={{ color: 'var(--color-muted-foreground)' }}>Remaining</p>
        </div>
        <div className="text-center min-w-0 flex-1">
          <p className="text-lg font-semibold truncate" style={{ color: 'var(--color-accent)' }}>{max}</p>
          <p className="text-xs truncate" style={{ color: 'var(--color-muted-foreground)' }}>Total</p>
        </div>
      </div>
    </div>
  );
}
