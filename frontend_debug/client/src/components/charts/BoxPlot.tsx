/**
 * Box Plot Component
 * Statistical visualization showing distribution of data
 */

interface BoxPlotData {
  name: string;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  outliers?: number[];
}

interface BoxPlotProps {
  data: BoxPlotData[];
  title?: string;
  unit?: string;
}

export default function BoxPlot({ data, title, unit = "" }: BoxPlotProps) {
  const allValues = data.flatMap(d => [d.min, d.max, ...(d.outliers || [])]);
  const globalMin = Math.min(...allValues);
  const globalMax = Math.max(...allValues);
  const range = globalMax - globalMin;
  const padding = range * 0.1;
  const chartMin = globalMin - padding;
  const chartMax = globalMax + padding;
  const chartRange = chartMax - chartMin;

  const scaleY = (value: number) => ((chartMax - value) / chartRange) * 200;

  return (
    <div className="azora-card p-6">
      {title && (
        <h3 className="text-lg font-bold text-[#ECE9F0] mb-4">{title}</h3>
      )}
      <div className="h-64 flex items-end justify-around px-4">
        {data.map((item, index) => {
          const boxWidth = 40;
          const whiskerWidth = 20;

          return (
            <div
              key={index}
              className="flex flex-col items-center animate-fade-in-up"
              style={{ animationDelay: `${index * 100}ms` }}
            >
              <svg width={boxWidth + 20} height={220} className="overflow-visible">
                {/* Y-axis reference lines */}
                {[0, 25, 50, 75, 100].map((percent, i) => {
                  const y = (percent / 100) * 200;
                  return (
                    <line
                      key={i}
                      x1={0}
                      y1={y}
                      x2={boxWidth + 20}
                      y2={y}
                      stroke="#ECE9F0"
                      strokeOpacity={0.05}
                    />
                  );
                })}

                {/* Upper whisker */}
                <line
                  x1={(boxWidth + 20) / 2}
                  y1={scaleY(item.max)}
                  x2={(boxWidth + 20) / 2}
                  y2={scaleY(item.q3)}
                  stroke="#0C9AE2"
                  strokeWidth={2}
                />
                <line
                  x1={(boxWidth + 20) / 2 - whiskerWidth / 2}
                  y1={scaleY(item.max)}
                  x2={(boxWidth + 20) / 2 + whiskerWidth / 2}
                  y2={scaleY(item.max)}
                  stroke="#0C9AE2"
                  strokeWidth={2}
                />

                {/* Box */}
                <rect
                  x={(boxWidth + 20 - boxWidth) / 2}
                  y={scaleY(item.q3)}
                  width={boxWidth}
                  height={scaleY(item.q1) - scaleY(item.q3)}
                  fill="url(#boxGradient)"
                  stroke="#0C9AE2"
                  strokeWidth={2}
                  rx={4}
                />

                {/* Median line */}
                <line
                  x1={(boxWidth + 20 - boxWidth) / 2}
                  y1={scaleY(item.median)}
                  x2={(boxWidth + 20 + boxWidth) / 2}
                  y2={scaleY(item.median)}
                  stroke="#B943DD"
                  strokeWidth={3}
                />

                {/* Lower whisker */}
                <line
                  x1={(boxWidth + 20) / 2}
                  y1={scaleY(item.q1)}
                  x2={(boxWidth + 20) / 2}
                  y2={scaleY(item.min)}
                  stroke="#0C9AE2"
                  strokeWidth={2}
                />
                <line
                  x1={(boxWidth + 20) / 2 - whiskerWidth / 2}
                  y1={scaleY(item.min)}
                  x2={(boxWidth + 20) / 2 + whiskerWidth / 2}
                  y2={scaleY(item.min)}
                  stroke="#0C9AE2"
                  strokeWidth={2}
                />

                {/* Outliers */}
                {item.outliers?.map((outlier, i) => (
                  <circle
                    key={i}
                    cx={(boxWidth + 20) / 2}
                    cy={scaleY(outlier)}
                    r={4}
                    fill="#EF4444"
                    stroke="#3d4468"
                    strokeWidth={2}
                  />
                ))}

                {/* Gradient definition */}
                <defs>
                  <linearGradient id="boxGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#0C9AE2" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="#B943DD" stopOpacity={0.3} />
                  </linearGradient>
                </defs>
              </svg>
              <span className="text-sm text-[#ECE9F0]/70 mt-2">{item.name}</span>
            </div>
          );
        })}
      </div>
      {/* Legend */}
      <div className="flex flex-wrap justify-center gap-4 mt-4 text-xs text-[#ECE9F0]/60">
        <span>Min: {globalMin.toFixed(1)}{unit}</span>
        <span>Max: {globalMax.toFixed(1)}{unit}</span>
      </div>
    </div>
  );
}
