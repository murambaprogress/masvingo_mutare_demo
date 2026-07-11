/**
 * Multi-Level Donut Chart Component
 * Displays nested donut rings for hierarchical data visualization
 */

import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";

interface DonutLevel {
  name: string;
  value: number;
  color: string;
}

interface MultiLevelDonutChartProps {
  innerData: DonutLevel[];
  outerData: DonutLevel[];
  title?: string;
  centerLabel?: string;
  centerValue?: string;
}

export default function MultiLevelDonutChart({
  innerData,
  outerData,
  title,
  centerLabel,
  centerValue,
}: MultiLevelDonutChartProps) {
  return (
    <div className="rounded-2xl p-6 overflow-hidden neu-card">
      {title && (
        <h3 className="text-lg font-bold text-[#3d4468] mb-4 text-center truncate">{title}</h3>
      )}
      <div className="relative h-64">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            {/* Outer Ring */}
            <Pie
              data={outerData}
              cx="50%"
              cy="50%"
              innerRadius={80}
              outerRadius={100}
              paddingAngle={2}
              dataKey="value"
              animationDuration={1500}
              animationBegin={200}
            >
              {outerData.map((entry, index) => (
                <Cell key={`outer-${index}`} fill={entry.color} stroke="transparent" />
              ))}
            </Pie>
            {/* Inner Ring */}
            <Pie
              data={innerData}
              cx="50%"
              cy="50%"
              innerRadius={50}
              outerRadius={70}
              paddingAngle={2}
              dataKey="value"
              animationDuration={1500}
            >
              {innerData.map((entry, index) => (
                <Cell key={`inner-${index}`} fill={entry.color} stroke="transparent" />
              ))}
            </Pie>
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
          </PieChart>
        </ResponsiveContainer>
        {/* Center Label */}
        {(centerLabel || centerValue) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none overflow-hidden px-2">
            {centerValue && (
              <span className="text-2xl font-bold text-[#3d4468] truncate">{centerValue}</span>
            )}
            {centerLabel && (
              <span className="text-sm text-[#9499b7] truncate">{centerLabel}</span>
            )}
          </div>
        )}
      </div>
      {/* Legend */}
      <div className="flex flex-wrap justify-center gap-4 mt-4">
        {outerData.map((item, index) => (
          <div key={index} className="flex items-center gap-2 min-w-0">
            <div
              className="w-3 h-3 rounded-full flex-shrink-0"
              style={{ backgroundColor: item.color }}
            />
            <span className="text-sm text-[#6c7293] truncate">{item.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
