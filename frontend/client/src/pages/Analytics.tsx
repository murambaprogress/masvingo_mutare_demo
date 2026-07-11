/**
 * Analytics — layout aligned with masvingoproposal.space-z.ai
 */

import { useState, useMemo } from "react";
import Layout from "@/components/Layout";
import { useAnalyticsTrends } from "@/hooks/useApi";
import {
  ANALYTICS_RANGES,
  GROUP_BY_OPTIONS,
  TANK_ORDER,
  TANK_COLORS,
  getLevelStyle,
  formatChartDate,
} from "@/lib/telemetryUtils";
import {
  Loader2,
  Gauge,
  Droplets,
  TrendingDown,
  TrendingUp,
  Thermometer,
  BarChart2,
  Clock,
  Layers,
} from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Legend,
  BarChart,
  Bar,
  Cell,
} from "recharts";

export default function Analytics() {
  const [selectedTankId, setSelectedTankId] = useState("all");
  const [groupBy, setGroupBy] = useState("auto");
  const [rangeKey, setRangeKey] = useState("7d");

  const range = ANALYTICS_RANGES.find((r) => r.label === rangeKey) ?? ANALYTICS_RANGES[1];
  const effectiveGroup = groupBy === "auto" ? range.autoGroup : groupBy;

  const { trends, loading } = useAnalyticsTrends({
    hours: range.hours,
    tankId: selectedTankId === "all" ? undefined : selectedTankId,
    groupBy: effectiveGroup,
  });

  const trendData = trends?.trend ?? [];
  const perTank = trends?.perTank ?? [];
  const perTankTrend = trends?.perTankTrend ?? [];
  const hourlyPattern = trends?.hourlyPattern ?? [];

  const rangeDatesText = useMemo(() => {
    const end = new Date();
    const start = new Date(end.getTime() - range.hours * 60 * 60 * 1000);
    
    const formatOptions: Intl.DateTimeFormatOptions = {
      month: "short",
      day: "numeric",
      year: "numeric",
    };
    
    if (range.hours <= 24) {
      return `${start.toLocaleDateString(undefined, formatOptions)} ${start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - ${end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    }
    
    return `${start.toLocaleDateString(undefined, formatOptions)} - ${end.toLocaleDateString(undefined, formatOptions)}`;
  }, [range.hours]);

  const volumeTrendData = useMemo(() => {
    return trendData.map(t => ({
      ...t,
      avgVolumeML: (t.avgVolume ?? 0) / 1000
    }));
  }, [trendData]);

  const avgVal = trendData.length > 0 ? trendData.reduce((s, t) => s + t.avgLevel, 0) / trendData.length : 0;
  const curVal = trendData.length > 0 ? trendData[trendData.length - 1].avgLevel : 0;
  const lowPoint = trendData.length > 0 ? trendData.reduce((min, t) => (t.minLevel < min.minLevel ? t : min), trendData[0]) : null;
  const trendDelta = trendData.length >= 2 ? trendData[trendData.length - 1].avgLevel - trendData[0].avgLevel : 0;

  const comparisonData = useMemo(() => {
    const times = Array.from(new Set(trendData.map((t) => t.time))).sort();
    return times.map((time) => {
      const row: Record<string, string | number | null> = { time };
      TANK_ORDER.forEach((name) => {
        const pt = perTankTrend.find((p) => p.time === time && p.name === name);
        row[name] = pt?.avgLevel ?? null;
      });
      return row;
    });
  }, [trendData, perTankTrend]);

  const radarData = perTank.map((t) => ({
    name: t.name,
    avgLevel: t.avgLevel,
    currentLevel: t.currentLevel,
    fullMark: 100,
  }));

  const healthDistribution = useMemo(() => {
    const healthy = perTank.filter((t) => t.avgLevel >= 60).length;
    const moderate = perTank.filter((t) => t.avgLevel >= 30 && t.avgLevel < 60).length;
    const critical = perTank.filter((t) => t.avgLevel < 30).length;
    return [
      { name: "Healthy (≥60%)", value: healthy, fill: "#10b981" },
      { name: "Moderate (30–59%)", value: moderate, fill: "#f59e0b" },
      { name: "Critical (<30%)", value: critical, fill: "#ef4444" },
    ].filter((d) => d.value > 0);
  }, [perTank]);

  const volumeBarData = perTank.map((t) => ({
    name: t.name,
    avgVolume: (t.avgVolume ?? 0) / 1000,
  }));

  const getLevelGradient = (level: number) => {
    if (level >= 60) return "from-emerald-500 to-emerald-700";
    if (level >= 30) return "from-amber-500 to-amber-700";
    return "from-[#cc0000] to-[#a30000]";
  };

  const statCards = [
    { label: "Average", value: `${avgVal.toFixed(1)}%`, icon: Gauge, gradient: getLevelGradient(avgVal), decoration: Gauge },
    { label: "Current", value: `${curVal.toFixed(1)}%`, icon: Droplets, gradient: getLevelGradient(curVal), decoration: Droplets },
    { label: "Lowest", value: lowPoint ? `${lowPoint.minLevel.toFixed(1)}%` : "—", icon: TrendingDown, gradient: "from-red-600 to-red-800", decoration: TrendingDown },
    { label: "Trend", value: `${trendDelta >= 0 ? "+" : ""}${trendDelta.toFixed(1)}%`, icon: trendDelta >= 0 ? TrendingUp : TrendingDown, gradient: trendDelta >= 0 ? "from-emerald-500 to-emerald-700" : "from-amber-500 to-amber-700", decoration: trendDelta >= 0 ? TrendingUp : TrendingDown, sub: effectiveGroup },
  ];

  const isAllTanks = selectedTankId === "all" || selectedTankId.startsWith("district:");
  const tankFilterOptions = ["all", "district:Mucheke District", "district:Rujeko District", ...TANK_ORDER];

  const tankFilterLabel = (tankId: string) => {
    if (tankId === "all") return "All Districts";
    if (tankId === "district:Mucheke District") return "Mucheke District";
    if (tankId === "district:Rujeko District") return "Rujeko District";
    return tankId;
  };

  return (
    <Layout title="Analytics" breadcrumb="Water level trends over time">
      <div className="space-y-5">
        {/* Filters row */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-wrap">
          <select
            value={selectedTankId}
            onChange={(e) => setSelectedTankId(e.target.value)}
            aria-label="Select tank or district"
            className="w-full sm:w-48 px-3 py-2 rounded-xl neu-raised text-sm text-[#3d4468] outline-none"
          >
            <optgroup label="Overview">
              <option value="all">All Districts</option>
              <option value="district:Mucheke District">Mucheke District</option>
              <option value="district:Rujeko District">Rujeko District</option>
            </optgroup>
            <optgroup label="Tanks">
              {TANK_ORDER.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </optgroup>
          </select>

          <select
            value={groupBy}
            onChange={(e) => setGroupBy(e.target.value)}
            className="w-full sm:w-36 px-3 py-2 rounded-xl neu-raised text-sm text-[#3d4468] outline-none"
          >
            {GROUP_BY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>

          <div className="flex items-center gap-3 sm:ml-auto flex-wrap">
            <span className="text-xs text-[#6c7293] font-bold bg-[#edf0f4]/80 px-3 py-1 h-7 flex items-center rounded-lg border border-[#bec3cf]/25 shadow-sm">
              {rangeDatesText}
            </span>
            <div className="flex items-center gap-1.5">
              {ANALYTICS_RANGES.map((r) => (
                <button
                  key={r.label}
                  onClick={() => setRangeKey(r.label)}
                  className={`text-xs px-2.5 py-1 h-7 rounded-lg font-medium transition-all ${
                    rangeKey === r.label ? "neu-pressed neu-accent-blue text-[#FFFDF7]" : "neu-raised text-[#6c7293]"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <fieldset className="w-full flex flex-wrap gap-2 pt-1" aria-label="Tank quick filters">
            {tankFilterOptions.map((tankId) => (
              <label
                key={tankId}
                className={`relative inline-flex h-8 min-w-0 cursor-pointer items-center gap-2 rounded-lg px-3 text-xs font-semibold transition-all ${
                  selectedTankId === tankId
                    ? "neu-pressed neu-accent-blue text-[#FFFDF7]"
                    : "neu-raised text-[#6c7293]"
                }`}
              >
                <input
                  type="radio"
                  name="analytics-tank-filter"
                  value={tankId}
                  checked={selectedTankId === tankId}
                  onChange={(e) => setSelectedTankId(e.target.value)}
                  className="sr-only"
                />
                <span
                  className={`h-2 w-2 rounded-full ${
                    selectedTankId === tankId ? "bg-[#FFFDF7]" : "bg-[#9499b7]/70"
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">{tankFilterLabel(tankId)}</span>
              </label>
            ))}
          </fieldset>
        </div>

        {/* 4 stat cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {statCards.map((s, index) => (
            <div key={s.label} className={`bg-gradient-to-br ${s.gradient} rounded-2xl p-5 relative overflow-hidden group hover:scale-[1.02] transition-transform duration-300 animate-fade-in-up hover-lift`}>
              <s.decoration className="w-16 h-16 text-[#FFFDF7]/10 absolute -right-2 -top-2 rotate-12 pointer-events-none" />
              <div className="absolute bottom-0 left-0 right-0 h-12 opacity-20 pointer-events-none">
                <svg viewBox="0 0 400 100" className="w-full h-full" preserveAspectRatio="none">
                  <path d="M0,50 C100,80 200,20 400,50 L400,100 L0,100 Z" fill="white" />
                </svg>
              </div>
              <div className="relative z-10">
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center backdrop-blur-sm flex-shrink-0">
                    <s.icon className="w-5 h-5 text-[#FFFDF7]" />
                  </div>
                  {s.sub && (
                    <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full flex-shrink-0 bg-white/20 text-[#FFFDF7] uppercase">
                      {s.sub}
                    </span>
                  )}
                </div>
                {loading ? (
                  <div className="h-8 w-16 bg-white/20 rounded animate-pulse mt-1" />
                ) : (
                  <p className="text-2xl font-bold text-[#FFFDF7] mb-1 truncate">{s.value}</p>
                )}
                <p className="text-[#FFFDF7]/85 text-xs font-medium truncate">{s.label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Water Level Trend */}
        <div className="neu-card p-4">
          <div className="flex items-center gap-2 mb-3">
            <Gauge className="h-4 w-4 text-[#9499b7]" />
            <h3 className="text-xs font-semibold text-[#6c7293] uppercase tracking-wider">Water Level Trend</h3>
          </div>
          {loading ? (
            <div className="h-[300px] flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#cc0000]" /></div>
          ) : trendData.length === 0 ? (
            <div className="h-[300px] flex items-center justify-center text-sm text-[#9499b7]">No data available.</div>
          ) : (
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} stroke="#bec3cf" />
                  <XAxis dataKey="time" tickFormatter={(v) => formatChartDate(v)} tick={{ fontSize: 10, fill: "#9499b7" }} />
                  <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 10, fill: "#9499b7" }} width={38} />
                  <Tooltip formatter={(v: number) => [`${v.toFixed(1)}%`, "Avg Level"]} labelFormatter={(l) => formatChartDate(String(l))} contentStyle={{ borderRadius: 8, fontSize: 12, background: "#e0e5ec" }} />
                  <ReferenceLine y={30} stroke="#ef4444" strokeDasharray="6 4" label={{ value: "Critical", position: "insideTopRight", fill: "#ef4444", fontSize: 10 }} />
                  <ReferenceLine y={60} stroke="#f59e0b" strokeDasharray="6 4" label={{ value: "Warning", position: "insideTopRight", fill: "#f59e0b", fontSize: 10 }} />
                  <Line type="monotone" dataKey="avgLevel" stroke={isAllTanks ? "#0ea5e9" : TANK_COLORS[selectedTankId] || "#0ea5e9"} strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {isAllTanks && (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
            {/* Per-Tank Comparison */}
            <div className="lg:col-span-3 neu-card p-4">
              <div className="flex items-center gap-2 mb-3">
                <Layers className="h-4 w-4 text-[#9499b7]" />
                <h3 className="text-xs font-semibold text-[#6c7293] uppercase tracking-wider">Per-Tank Comparison</h3>
              </div>
              {loading ? (
                <div className="h-[260px] flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#cc0000]" /></div>
              ) : (
                <div className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={comparisonData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} stroke="#bec3cf" />
                      <XAxis dataKey="time" tickFormatter={(v) => formatChartDate(v)} tick={{ fontSize: 10, fill: "#9499b7" }} />
                      <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 10, fill: "#9499b7" }} width={38} />
                      <Tooltip contentStyle={{ borderRadius: 8, fontSize: 11, background: "#e0e5ec" }} />
                      <Legend iconType="circle" iconSize={6} wrapperStyle={{ fontSize: 11 }} />
                      {TANK_ORDER.map((name) => (
                        <Line key={name} type="monotone" dataKey={name} stroke={TANK_COLORS[name]} strokeWidth={1.8} dot={false} connectNulls />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Volume Trend */}
            <div className="lg:col-span-2 neu-card p-4">
              <div className="flex items-center gap-2 mb-3">
                <TrendingUp className="h-4 w-4 text-[#9499b7]" />
                <h3 className="text-xs font-semibold text-[#6c7293] uppercase tracking-wider">Volume Trend</h3>
              </div>
              {loading ? (
                <div className="h-[260px] flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#cc0000]" /></div>
              ) : (
                <div className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={volumeTrendData} margin={{ top: 8, right: 16, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} stroke="#bec3cf" />
                      <XAxis dataKey="time" tickFormatter={(v) => formatChartDate(v)} tick={{ fontSize: 10, fill: "#9499b7" }} />
                      <YAxis tick={{ fontSize: 10, fill: "#9499b7" }} width={45} tickFormatter={(v) => `${v.toFixed(1)} ML`} />
                      <Tooltip formatter={(v: number) => [`${v.toFixed(2)} ML`, "Volume"]} labelFormatter={(l) => formatChartDate(String(l))} contentStyle={{ borderRadius: 8, fontSize: 11, background: "#e0e5ec" }} />
                      <Line type="monotone" dataKey="avgVolumeML" stroke="#0ea5e9" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Volume by Tank */}
          <div className="neu-card p-4">
            <div className="flex items-center gap-2 mb-3">
              <BarChart2 className="h-4 w-4 text-[#9499b7]" />
              <h3 className="text-xs font-semibold text-[#6c7293] uppercase tracking-wider">Volume by Tank</h3>
              <span className="text-[10px] text-[#9499b7] ml-auto">Average volume per tank during period</span>
            </div>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={volumeBarData} margin={{ top: 5, right: 10, left: -10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} stroke="#bec3cf" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#9499b7" }} />
                  <YAxis tick={{ fontSize: 10, fill: "#9499b7" }} tickFormatter={(v) => `${v.toFixed(1)} ML`} width={45} />
                  <Tooltip formatter={(v: number) => [`${v.toFixed(2)} ML`, "Avg Volume"]} contentStyle={{ borderRadius: 8, background: "#e0e5ec" }} />
                  <Bar dataKey="avgVolume" radius={[4, 4, 0, 0]} barSize={32}>
                    {volumeBarData.map((e) => (
                      <Cell key={e.name} fill={TANK_COLORS[e.name] || "#6b7280"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Average Levels */}
          <div className="neu-card p-4">
            <div className="flex items-center gap-2 mb-3">
              <Gauge className="h-4 w-4 text-[#9499b7]" />
              <h3 className="text-xs font-semibold text-[#6c7293] uppercase tracking-wider">Average Levels</h3>
              <span className="text-[10px] text-[#9499b7] ml-auto">Average level per tank during period</span>
            </div>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={perTank} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} opacity={0.2} stroke="#bec3cf" />
                  <XAxis type="number" domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 10, fill: "#9499b7" }} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 10, fill: "#9499b7" }} width={80} />
                  <Tooltip formatter={(v: number) => [`${v.toFixed(1)}%`, "Avg Level"]} contentStyle={{ borderRadius: 8, background: "#e0e5ec" }} />
                  <Bar dataKey="avgLevel" radius={[0, 4, 4, 0]} barSize={16}>
                    {perTank.map((e) => (
                      <Cell key={e.name} fill={TANK_COLORS[e.name] || "#6b7280"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* 24-Hour Level Pattern */}
        {hourlyPattern.length > 0 && (
          <div className="neu-card p-4">
            <div className="flex items-center gap-2 mb-3">
              <Clock className="h-4 w-4 text-[#9499b7]" />
              <h3 className="text-xs font-semibold text-[#6c7293] uppercase tracking-wider">24-Hour Level Pattern</h3>
            </div>
            <div className="h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={hourlyPattern} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} stroke="#bec3cf" />
                  <XAxis dataKey="hour" tick={{ fontSize: 9, fill: "#9499b7" }} interval={2} />
                  <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 9, fill: "#9499b7" }} width={38} />
                  <Tooltip formatter={(v: number) => [`${v.toFixed(1)}%`, "Avg Level"]} contentStyle={{ borderRadius: 8, background: "#e0e5ec" }} />
                  <ReferenceLine y={30} stroke="#ef4444" strokeDasharray="6 4" strokeWidth={0.8} />
                  <Line type="monotone" dataKey="avgLevel" stroke="#8b5cf6" strokeWidth={2} dot={{ r: 2.5, fill: "#8b5cf6" }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
