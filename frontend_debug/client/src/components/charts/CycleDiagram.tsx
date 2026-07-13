/**
 * Cycle Diagram Component
 * Circular flow diagram showing process stages
 */

import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";

interface CycleStage {
  name: string;
  value: number;
  color: string;
  description?: string;
}

interface CycleDiagramProps {
  data: CycleStage[];
  title?: string;
  centerLabel?: string;
}

export default function CycleDiagram({
  data,
  title,
  centerLabel,
}: CycleDiagramProps) {
  return (
    <div className="azora-card p-6 overflow-hidden">
      {title && (
        <h3 className="text-lg font-bold text-[#3d4468] mb-4 text-center truncate">{title}</h3>
      )}
      <div className="relative h-64">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={50}
              outerRadius={90}
              paddingAngle={3}
              dataKey="value"
              strokeWidth={2}
              stroke="#FFFFFF"
              animationDuration={1500}
              animationBegin={200}
            >
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                backgroundColor: "#FFFFFF",
                border: "1px solid rgba(12, 154, 226, 0.3)",
                borderRadius: "12px",
                color: "#3d4468",
              }}
              formatter={(value: number, name: string, props: any) => [
                `${value} items`,
                props.payload.name
              ]}
            />
          </PieChart>
        </ResponsiveContainer>
        {/* Center label */}
        {centerLabel && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden">
            <div className="text-center px-2">
              <p className="text-sm text-[#9499b7] truncate">{centerLabel}</p>
              <p className="text-xl font-bold text-[#3d4468] truncate">
                {data.reduce((sum, item) => sum + item.value, 0)}
              </p>
            </div>
          </div>
        )}
      </div>
      {/* Legend with descriptions */}
      <div className="grid grid-cols-2 gap-3 mt-4">
        {data.map((item, index) => (
          <div
            key={index}
            className="flex items-center gap-2 p-2 rounded-lg bg-white/50 border border-blue-100"
          >
            <div
              className="w-3 h-3 rounded-full flex-shrink-0"
              style={{ backgroundColor: item.color }}
            />
            <div className="min-w-0">
              <p className="text-sm font-medium truncate" style={{ color: item.color }}>{item.name}</p>
              <p className="text-xs text-[#9499b7]">{item.value} items</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
