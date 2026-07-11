import { useEffect, useMemo, useState } from "react";
import { useLocation, Link } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { useDashboardSummary, useAnalyticsTrends } from "@/hooks/useApi";
import Layout from "@/components/Layout";
import { getLevelStyle, formatVolumeM3, formatChartDate } from "@/lib/telemetryUtils";
import WaterTank from "@/components/charts/WaterTank";
import {
  Cylinder,
  Gauge,
  Droplets,
  AlertTriangle,
  Loader2,
  Wifi,
  WifiOff,
  TrendingUp,
  Activity,
  ArrowUpRight,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

const SENDING_GRACE_MS = 30 * 60 * 1000;

export default function Dashboard() {
  const [, setLocation] = useLocation();
  const { isAuthenticated, isLoading: authLoading } = useAuth();

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      setLocation("/login");
    }
  }, [isAuthenticated, authLoading, setLocation]);

  // Show loading while checking auth
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#cc0000]" />
      </div>
    );
  }

  // Don't render anything if not authenticated (will redirect)
  if (!isAuthenticated) {
    return null;
  }

  return <DashboardContent />;
}

function DashboardContent() {
  const { data, loading, error } = useDashboardSummary();
  const { trends, loading: trendsLoading } = useAnalyticsTrends({ hours: 168 }); // Last 7 days overview
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 10000);
    return () => window.clearInterval(timer);
  }, []);

  const formatShortLastSeen = (iso: string, currentNowMs: number) => {
    const date = new Date(iso);
    const diffMs = currentNowMs - date.getTime();
    if (diffMs < 60 * 1000) return "just now";
    const diffMins = Math.floor(diffMs / (60 * 1000));
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMs / (60 * 60 * 1000));
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffMs / (24 * 60 * 60 * 1000));
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString([], { month: "short", day: "numeric" });
  };

  const summary = data?.summary ?? {
    totalTanks: 0,
    onlineTanks: 0,
    avgLevel: 0,
    totalVolume: 0,
    totalCapacity: 0,
    fillRate: 0,
    activeAlerts: 0,
  };
  const tanks = data?.tanks ?? [];
  const trendData = trends?.trend ?? [];

  const isTankSendingNow = (lastCommunication: string) => {
    const lastSeenMs = new Date(lastCommunication).getTime();
    return Number.isFinite(lastSeenMs) && nowMs - lastSeenMs <= SENDING_GRACE_MS;
  };

  const districtSensorsOnline = (districtName: string) => {
    const districtTanks = tanks.filter((tank) => tank.location === districtName);
    return districtTanks.length > 0 && districtTanks.every((tank) => tank.status === "online" && isTankSendingNow(tank.lastCommunication));
  };

  const muchekeOnline = districtSensorsOnline("Mucheke District");
  const rujekoOnline = districtSensorsOnline("Rujeko District");

  const onlineCount = (muchekeOnline ? 1 : 0) + (rujekoOnline ? 1 : 0);

  let districtCommStatus = "All Online";
  let districtCommColor = "text-emerald-600 bg-emerald-500/10";
  if (onlineCount === 0) {
    districtCommStatus = "All Offline";
    districtCommColor = "text-red-600 bg-red-500/10";
  } else if (onlineCount === 1) {
    districtCommStatus = muchekeOnline ? "Mucheke Online" : "Rujeko Online";
    districtCommColor = "text-amber-600 bg-amber-500/10";
  }

  const volumeTrendData = useMemo(() => {
    return trendData.map((t) => ({
      ...t,
      totalVolumeML: (t.avgVolume * summary.totalTanks) / 1000,
    }));
  }, [trendData, summary.totalTanks]);

  const stats = [
    {
      label: "Tanks",
      value: String(summary.totalTanks),
      icon: Cylinder,
      gradient: "from-blue-600 to-blue-800",
      decoration: Cylinder,
    },
    {
      label: "Avg Level",
      value: `${summary.avgLevel.toFixed(1)}%`,
      icon: Gauge,
      gradient: "from-emerald-500 to-emerald-700",
      decoration: Gauge,
    },
    {
      label: "Volume",
      value: `${(summary.totalVolume / 1000).toFixed(2)} ML`,
      icon: Droplets,
      gradient: "from-violet-500 to-violet-700",
      decoration: Droplets,
    },
    {
      label: "Alerts",
      value: String(summary.activeAlerts),
      icon: AlertTriangle,
      gradient: summary.activeAlerts > 0 ? "from-[#cc0000] to-[#a30000]" : "from-[#6c7293] to-[#4c5270]",
      decoration: AlertTriangle,
      href: "/alerts",
    },
  ];

  return (
    <Layout title="Dashboard" breadcrumb="Water tank levels at a glance">
      <div className="space-y-6">
        {loading ? (
          <div className="h-[400px] flex items-center justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-[#cc0000]" />
          </div>
        ) : error ? (
          <div className="neu-card p-8 text-center">
            <AlertTriangle className="h-10 w-10 text-[#cc0000] mx-auto mb-3" />
            <p className="text-[#3d4468] font-semibold">Unable to load Masvingo database data</p>
            <p className="text-sm text-[#9499b7] mt-1">{error}</p>
          </div>
        ) : (
          <>
            {/* Summary Metrics Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {stats.map((stat, index) => {
                const CardContent = (
                  <div className={`bg-gradient-to-br ${stat.gradient} rounded-2xl p-5 relative overflow-hidden group hover:scale-[1.02] transition-transform duration-300 animate-fade-in-up hover-lift`}>
                    <stat.decoration className="w-16 h-16 text-[#FFFDF7]/10 absolute -right-2 -top-2 rotate-12 pointer-events-none" />
                    <div className="absolute bottom-0 left-0 right-0 h-12 opacity-20 pointer-events-none">
                      <svg viewBox="0 0 400 100" className="w-full h-full" preserveAspectRatio="none">
                        <path d="M0,50 C100,80 200,20 400,50 L400,100 L0,100 Z" fill="white" />
                      </svg>
                    </div>
                    <div className="relative z-10">
                      <div className="flex items-center justify-between mb-3">
                        <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center backdrop-blur-sm flex-shrink-0">
                          <stat.icon className="w-5 h-5 text-[#FFFDF7]" />
                        </div>
                      </div>
                      <p className="text-3xl font-bold text-[#FFFDF7] mb-1 truncate">{stat.value}</p>
                      <p className="text-[#FFFDF7]/80 text-sm font-medium truncate">{stat.label}</p>
                    </div>
                  </div>
                );

                return stat.href ? (
                  <Link key={index} href={stat.href} className="cursor-pointer">
                    {CardContent}
                  </Link>
                ) : (
                  <div key={index}>{CardContent}</div>
                );
              })}
            </div>

            {/* Analytics & System Activity Row */}
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
              {/* Level History Trend Card */}
              <div className="lg:col-span-3 neu-card p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-[#cc0000]" />
                    <h3 className="text-xs font-black text-[#3d4468] uppercase tracking-wider">Total Volume</h3>
                  </div>
                  <Link href="/analytics" className="text-xs text-[#cc0000] font-bold hover:underline flex items-center gap-0.5">
                    View Analytics <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
                
                {trendsLoading ? (
                  <div className="h-[200px] flex items-center justify-center">
                    <Loader2 className="w-6 h-6 animate-spin text-[#cc0000]" />
                  </div>
                ) : volumeTrendData.length === 0 ? (
                  <div className="h-[200px] flex items-center justify-center text-sm text-[#9499b7]">
                    No historical data available
                  </div>
                ) : (
                  <div className="h-[200px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={volumeTrendData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                        <defs>
                          <linearGradient id="volumeGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.25}/>
                            <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.15} stroke="#bec3cf" />
                        <XAxis dataKey="time" tickFormatter={(v) => formatChartDate(v)} tick={{ fontSize: 9, fill: "#9499b7" }} />
                        <YAxis domain={[0, 16.5]} tickFormatter={(v) => `${v.toFixed(1)}M`} tick={{ fontSize: 9, fill: "#9499b7" }} width={35} />
                        <Tooltip 
                          formatter={(v: number) => [`${v.toFixed(2)} ML`, "Total Volume"]} 
                          labelFormatter={(l) => formatChartDate(String(l))}
                          contentStyle={{ borderRadius: 8, fontSize: 11, background: "#e0e5ec" }} 
                        />
                        <Area type="monotone" dataKey="totalVolumeML" stroke="#8b5cf6" strokeWidth={2} fillOpacity={1} fill="url(#volumeGradient)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              {/* Status Overview Card */}
              <div className="lg:col-span-2 neu-card p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-4">
                    <TrendingUp className="h-4 w-4 text-[#cc0000]" />
                    <h3 className="text-xs font-black text-[#3d4468] uppercase tracking-wider">System Information</h3>
                  </div>
                  
                  <div className="space-y-4">
                    <div className="flex justify-between items-center p-3 rounded-xl neu-pressed">
                      <span className="text-xs text-[#9499b7] font-semibold">District Communication</span>
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-lg ${districtCommColor}`}>
                        {districtCommStatus}
                      </span>
                    </div>

                    <div className="flex justify-between items-center p-3 rounded-xl neu-pressed">
                      <span className="text-xs text-[#9499b7] font-semibold">Active Alarms</span>
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
                        summary.activeAlerts > 0 
                          ? "bg-[#cc0000]/10 text-[#cc0000]" 
                          : "bg-emerald-500/10 text-emerald-600"
                      }`}>
                        {summary.activeAlerts > 0 ? `${summary.activeAlerts} Triggered` : "0 Triggered"}
                      </span>
                    </div>

                    <div className="flex justify-between items-center p-3 rounded-xl neu-pressed">
                      <span className="text-xs text-[#9499b7] font-semibold">Average Supply Level</span>
                      <span className="text-xs text-blue-600 font-bold bg-blue-500/10 px-2.5 py-1 rounded-lg">
                        {summary.avgLevel.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#bec3cf]/20 text-[10px] text-[#9499b7] font-medium flex justify-between items-center mt-4">
                  <span>Last update: Just now</span>
                  <span className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span> Live Sync
                  </span>
                </div>
              </div>
            </div>

            {/* Water Tanks Grid */}
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-6">
              {tanks.map((tank, index) => {
                const style = getLevelStyle(tank.currentLevel);
                const vol = tank.latestReading?.volume ?? Math.round((tank.currentLevel / 100) * tank.capacity);

                const colSpanClass = index >= 3
                  ? "md:col-span-1 lg:col-span-3"
                  : index === 2
                    ? "md:col-span-2 lg:col-span-2"
                    : "md:col-span-1 lg:col-span-2";

                return (
                  <div
                    key={tank.id}
                    className={`flip-card ${colSpanClass}`}
                  >
                    <div className="flip-card-inner">
                      {/* FRONT FACE: WaterTank Visual (Matching attached design) */}
                      <div className="flip-card-front">
                        <WaterTank
                          level={tank.currentLevel}
                          deviceName={tank.name}
                          status={tank.status === "online" ? "online" : "offline"}
                          lastComm={formatShortLastSeen(tank.lastCommunication, nowMs)}
                          title="VOLUME"
                          volumeLabel={`${(vol / 1000).toFixed(2)} ML`}
                          deadWaterLevel={5}
                        />
                      </div>

                      {/* BACK FACE: Detailed Info Card */}
                      <div className="flip-card-back">
                        <div className="neu-card p-5 flex flex-col justify-between space-y-4 h-full">
                          {/* Header: Name and Status */}
                          <div className="flex items-center justify-between">
                            <div>
                              <h4 className="text-lg font-black text-[#3d4468] tracking-tight">{tank.name}</h4>
                              <span className="text-[10px] text-[#9499b7] font-mono tracking-wider">{tank.location}</span>
                            </div>
                            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold capitalize ${
                              tank.status === "online"
                                ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20"
                                : "bg-red-500/10 text-red-600 border border-red-500/20"
                            }`}>
                              {tank.status === "online" ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                              {tank.status}
                            </span>
                          </div>

                          {/* Level percentage large display */}
                          <div className="flex items-baseline justify-between mt-2">
                            <span className={`text-4xl font-black tracking-tight ${style.text}`}>
                              {tank.currentLevel.toFixed(1)}%
                            </span>
                            <span className="text-xs text-[#9499b7] font-bold uppercase tracking-wider">Fill Level</span>
                          </div>

                          {/* Progress Bar */}
                          <div className="w-full bg-[#edf0f4] h-3 rounded-full overflow-hidden neu-pressed">
                            <div 
                              className={`h-full rounded-full transition-all duration-500 ${
                                tank.currentLevel >= 60 ? "bg-gradient-to-r from-emerald-400 to-emerald-600" :
                                tank.currentLevel >= 30 ? "bg-gradient-to-r from-amber-400 to-amber-600" :
                                "bg-gradient-to-r from-red-500 to-[#cc0000]"
                              }`} 
                              style={{ width: `${tank.currentLevel}%` }} 
                            />
                          </div>

                          {/* Footer values: Volume, Alert count */}
                          <div className="flex items-center justify-between text-xs border-t border-[#bec3cf]/20 pt-3 mt-1">
                            <div className="flex flex-col">
                              <span className="text-[10px] text-[#9499b7] uppercase font-bold tracking-wider">Volume</span>
                              <span className="text-[#3d4468] font-bold text-sm mt-0.5">{(vol / 1000).toFixed(2)} ML</span>
                            </div>
                          </div>

                          {/* Active alerts counter pill */}
                          <div className="flex justify-between items-center pt-2">
                            <span className="text-[10px] text-[#9499b7] font-medium">Alerts Status</span>
                            {tank.activeAlerts > 0 ? (
                              <span className="px-2.5 py-0.5 rounded-full bg-[#cc0000]/10 text-[#cc0000] text-xs font-bold">
                                {tank.activeAlerts} {tank.activeAlerts === 1 ? "Alert" : "Alerts"}
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 text-xs font-bold">
                                None
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </Layout>
  );
}
