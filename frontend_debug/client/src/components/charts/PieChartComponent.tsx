/**
 * Pie Chart Component
 * Standard pie chart for distribution visualization
 */

import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from "recharts";

interface PieData {
  name: string;
  value: number;
  color: string;
}

interface PieChartComponentProps {
  data: PieData[];
  title?: string;
  showLegend?: boolean;
  innerRadius?: number;
}

export default function PieChartComponent({
  data,
  title,
  showLegend = true,
  innerRadius = 0,
}: PieChartComponentProps) {
  const total = data.reduce((sum, item) => sum + item.value, 0);

  return (
    <div className="azora-card p-6 overflow-hidden">
      {title && (
        <h3 className="text-lg font-bold text-[#3d4468] mb-4 truncate">{title}</h3>
      )}
      <div className="h-64 relative overflow-hidden">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={innerRadius}
              outerRadius={80}
              paddingAngle={2}
              dataKey="value"
              label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
              labelLine={{ stroke: "#3d4468", strokeWidth: 1, strokeOpacity: 0.5 }}
              animationDuration={1500}
              animationBegin={200}
            >
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} stroke="transparent" />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                backgroundColor: "#FFFFFF",
                border: "1px solid rgba(12, 154, 226, 0.3)",
                borderRadius: "12px",
                color: "#3d4468",
              }}
              formatter={(value: number) => [`${value} (${((value / total) * 100).toFixed(1)}%)`, ""]}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      {showLegend && (
        <div className="flex flex-wrap justify-center gap-4 mt-4">
          {data.map((item, index) => (
            <div key={index} className="flex items-center gap-2 min-w-0">
              <div
                className="w-3 h-3 rounded-full flex-shrink-0"
                style={{ backgroundColor: item.color }}
              />
              <span className="text-sm truncate" style={{ color: item.color }}>{item.name}: {item.value}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
