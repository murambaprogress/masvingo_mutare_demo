/**
 * Angular Gauge Component
 * Displays a speedometer-style gauge for metrics like signal strength, battery level
 */

interface AngularGaugeProps {
  value: number;
  min?: number;
  max?: number;
  title?: string;
  unit?: string;
  thresholds?: { value: number; color: string }[];
}

export default function AngularGauge({
  value,
  min = 0,
  max = 100,
  title,
  unit = "%",
  thresholds = [
    { value: 30, color: "#EF4444" },
    { value: 60, color: "#F59E0B" },
    { value: 100, color: "#10B981" },
  ],
}: AngularGaugeProps) {
  const percentage = ((value - min) / (max - min)) * 100;
  const angle = (percentage / 100) * 180 - 90; // -90 to 90 degrees

  // Determine color based on thresholds
  let currentColor = thresholds[thresholds.length - 1].color;
  for (const threshold of thresholds) {
    if (percentage <= threshold.value) {
      currentColor = threshold.color;
      break;
    }
  }

  const formatValue = (v: number) => (Number.isInteger(v) ? v.toFixed(0) : v.toFixed(1));

  return (
    <div className="flex flex-col items-center w-full">
      {title && (
        <h3 className="text-sm font-semibold text-[#3d4468] mb-3 text-center">{title}</h3>
      )}
      <div className="relative w-36 h-20 mx-auto mb-2">
        {/* Background Arc */}
        <svg viewBox="0 0 200 110" className="w-full h-full">
          {/* Outer ring background */}
          <path
            d="M 20 100 A 80 80 0 0 1 180 100"
            fill="none"
            stroke="#bec3cf"
            strokeWidth="16"
            strokeLinecap="round"
            strokeOpacity="0.4"
          />
          {/* Tick marks */}
          {[0, 25, 50, 75, 100].map((tick, i) => {
            const tickAngle = ((tick / 100) * 180 - 180) * (Math.PI / 180);
            const x1 = 100 + 70 * Math.cos(tickAngle);
            const y1 = 100 + 70 * Math.sin(tickAngle);
            const x2 = 100 + 80 * Math.cos(tickAngle);
            const y2 = 100 + 80 * Math.sin(tickAngle);
            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#3d4468"
                strokeWidth="2"
                opacity="0.3"
              />
            );
          })}
          {/* Colored segments */}
          {thresholds.map((threshold, i) => {
            const startPercent = i === 0 ? 0 : thresholds[i - 1].value;
            const endPercent = threshold.value;
            const startAngle = ((startPercent / 100) * 180 - 180) * (Math.PI / 180);
            const endAngle = ((endPercent / 100) * 180 - 180) * (Math.PI / 180);
            const x1 = 100 + 72 * Math.cos(startAngle);
            const y1 = 100 + 72 * Math.sin(startAngle);
            const x2 = 100 + 72 * Math.cos(endAngle);
            const y2 = 100 + 72 * Math.sin(endAngle);
            const largeArc = endPercent - startPercent > 50 ? 1 : 0;
            return (
              <path
                key={i}
                d={`M ${x1} ${y1} A 72 72 0 ${largeArc} 1 ${x2} ${y2}`}
                fill="none"
                stroke={threshold.color}
                strokeWidth="8"
                opacity="0.3"
              />
            );
          })}
          {/* Needle */}
          <g transform={`rotate(${angle}, 100, 100)`} style={{ transition: 'transform 1.5s cubic-bezier(0.34, 1.56, 0.64, 1)' }}>
            <polygon
              points="100,30 95,100 105,100"
              fill={currentColor}
              filter="drop-shadow(0 2px 4px rgba(0,0,0,0.3))"
            />
            <circle cx="100" cy="100" r="8" fill="#3d4468" />
            <circle cx="100" cy="100" r="4" fill={currentColor} />
          </g>
        </svg>
      </div>
      {/* Value display */}
      <div className="text-center mb-3">
        <span className="text-2xl font-bold" style={{ color: currentColor }}>
          {formatValue(value)}{unit}
        </span>
      </div>
      {/* Legend - horizontal, compact */}
      <div className="flex justify-center gap-4 mt-1">
        {thresholds.map((t, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <div
              className="w-2.5 h-2.5 rounded-full flex-shrink-0"
              style={{ backgroundColor: t.color }}
            />
            <span className="text-xs text-[#9499b7] font-medium">
              {i === 0 ? "Low" : i === 1 ? "Med" : "High"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
