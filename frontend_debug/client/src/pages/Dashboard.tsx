/**
 * Dashboard Page - Light Theme with White Background
 * Design: Clean white cards with ocean blue accents
 */

import { useEffect, useMemo, useState, useRef } from "react";
import { useLocation, Link } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { useDashboardStats, useRealtimeReadings } from "@/hooks/useApi";
import { getToken, API_BASE_URL, getCalibratedLatestPerTank, getDashboardActivity, getDashboardSignalStrength, getDashboardVolumeTrend, getStorageStats, getUserSettings, type StorageStats, type DashboardActivityDay, type DashboardVolumeTrendDay } from "@/lib/api";
import { formatLastSeenText, isGatewayOnlineFromLastSeen } from "@/lib/lastSeen";
import Layout from "@/components/Layout";
import { OceanWave } from "@/components/ui/ocean-wave";
import {
  CloudRain,
  CloudUpload,
  Cylinder,
  Waves,
  Droplet,
  Clock,
  FileText,
  Ship,
  Gauge,
  Droplets,
  Loader2,
  Wifi,
  WifiOff,
  Radio,
  MapPin,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from "lucide-react";
import { AnimatedList } from "@/components/ui/animated-list";
import {
  MultiLevelDonutChart,
  AngularGauge,
  AreaStreamChart,
  RadarChartComponent,
} from "@/components/charts";

// Interactive aerial image viewer with pan + zoom
function AerialViewer() {
  const [scale, setScale] = useState(2.2);
  const [offset, setOffset] = useState({ x: -28, y: -18 });
  const [isDragging, setIsDragging] = useState(false);
  const [imgError, setImgError] = useState(false);
  const dragStart = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  const clamp = (x: number, y: number, s: number) => {
    const max = ((s - 1) / 2) * 100;
    return { x: Math.max(-max, Math.min(max, x)), y: Math.max(-max, Math.min(max, y)) };
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    setScale(s => {
      const next = Math.min(5, Math.max(1, s - e.deltaY * 0.003));
      setOffset(o => clamp(o.x, o.y, next));
      return next;
    });
  };

  const onMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  };

  const onMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || !dragStart.current) return;
    const dx = (e.clientX - dragStart.current.x) / scale * 0.8;
    const dy = (e.clientY - dragStart.current.y) / scale * 0.8;
    setOffset(clamp(dragStart.current.ox + dx, dragStart.current.oy + dy, scale));
  };

  const onUp = () => setIsDragging(false);

  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    setIsDragging(true);
    dragStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, ox: offset.x, oy: offset.y };
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (!isDragging || !dragStart.current || e.touches.length !== 1) return;
    const dx = (e.touches[0].clientX - dragStart.current.x) / scale * 0.8;
    const dy = (e.touches[0].clientY - dragStart.current.y) / scale * 0.8;
    setOffset(clamp(dragStart.current.ox + dx, dragStart.current.oy + dy, scale));
  };

  const zoom = (delta: number) => setScale(s => {
    const next = Math.min(5, Math.max(1, s + delta));
    setOffset(o => clamp(o.x, o.y, next));
    return next;
  });

  const reset = () => { setScale(2.2); setOffset({ x: -28, y: -18 }); };

  return (
    <div className="neu-card p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-bold text-[#3d4468] flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg neu-raised flex items-center justify-center">
            <Waves className="w-4 h-4 text-[#6c7293]" />
          </div>
          Tank Site — Aerial View
        </h3>
        <div className="flex items-center gap-1">
          <button onClick={() => zoom(0.4)} className="w-8 h-8 rounded-lg neu-raised flex items-center justify-center text-[#6c7293] hover:text-[#3d4468] transition-colors" title="Zoom in">
            <ZoomIn className="w-4 h-4" />
          </button>
          <button onClick={() => zoom(-0.4)} className="w-8 h-8 rounded-lg neu-raised flex items-center justify-center text-[#6c7293] hover:text-[#3d4468] transition-colors" title="Zoom out">
            <ZoomOut className="w-4 h-4" />
          </button>
          <button onClick={reset} className="w-8 h-8 rounded-lg neu-raised flex items-center justify-center text-[#6c7293] hover:text-[#3d4468] transition-colors" title="Reset view">
            <RotateCcw className="w-4 h-4" />
          </button>
          <span className="text-[10px] text-[#9499b7] font-semibold ml-1">{Math.round(scale * 100)}%</span>
        </div>
      </div>
      <div
        className="h-80 rounded-xl overflow-hidden neu-pressed relative select-none"
        style={{ cursor: isDragging ? "grabbing" : "grab" }}
        onWheel={handleWheel}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onUp}
        onMouseLeave={onUp}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onUp}
      >
        {!imgError ? (
          <img
            src="/site-aerial.jpg"
            alt="Aerial view of Chirongo water tank site"
            draggable={false}
            onError={() => setImgError(true)}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              transform: `scale(${scale}) translate(${offset.x}px, ${offset.y}px)`,
              transformOrigin: "center center",
              transition: isDragging ? "none" : "transform 0.15s ease",
              userSelect: "none",
              pointerEvents: "none",
            }}
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center flex-col gap-2" style={{ background: "#e0e5ec" }}>
            <MapPin className="w-10 h-10 text-[#bec3cf]" />
            <p className="text-sm text-[#9499b7] font-medium">Aerial image not available</p>
          </div>
        )}
        <div className="absolute bottom-2 right-2 px-2 py-1 rounded-lg text-[9px] font-semibold text-[#9499b7] pointer-events-none" style={{ background: "rgba(224,229,236,0.85)" }}>
          Drag to pan · Scroll to zoom
        </div>
      </div>
    </div>
  );
}

// Gateway configuration
const GATEWAYS = [
  { id: '9YA123F0TFZ69A7T', defaultName: 'Mucheke District', tankCount: 3 },
  { id: 'AZ805X1845U5C7DL', defaultName: 'Rujeko District', tankCount: 2 },
];
const MASVINGO_GATEWAY_IDS = new Set(GATEWAYS.map(g => g.id));

// Custom names storage key
const GATEWAY_NAMES_KEY = 'hydrocloud_gateway_names';
type CustomNames = Record<string, string>;

function loadGatewayNames(): CustomNames {
  try {
    const stored = localStorage.getItem(GATEWAY_NAMES_KEY);
    return stored ? JSON.parse(stored) : {};
  } catch { return {}; }
}

function getGatewayName(gatewayId: string, customNames: CustomNames): string {
  if (customNames[gatewayId]) return customNames[gatewayId];
  const gateway = GATEWAYS.find(g => g.id === gatewayId);
  return gateway?.defaultName || gatewayId;
}

interface GatewayStatus {
  gateway_id: string;
  is_online: boolean;
  last_seen: string;
  message_count: number;
}

function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes)) return "—";
  const b = Math.max(0, bytes);
  const kb = 1024;
  const mb = kb * 1024;
  const gb = mb * 1024;
  if (b >= gb) return `${(b / gb).toFixed(2)} GB`;
  if (b >= mb) return `${(b / mb).toFixed(2)} MB`;
  if (b >= kb) return `${(b / kb).toFixed(2)} KB`;
  return `${b.toFixed(0)} B`;
}

function bytesToGb(bytes: number): number {
  const gb = 1024 * 1024 * 1024;
  return bytes / gb;
}

function weekdayLabelFromIsoDate(isoDate: string): string {
  // isoDate is YYYY-MM-DD
  const d = new Date(`${isoDate}T00:00:00`);
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const idx = d.getDay();
  return names[idx] || isoDate;
}

const activityDataSeed = [
  { name: "Mon", levelAlerts: 0, offlineAlerts: 0, totalML: 0 },
  { name: "Tue", levelAlerts: 0, offlineAlerts: 0, totalML: 0 },
  { name: "Wed", levelAlerts: 0, offlineAlerts: 0, totalML: 0 },
  { name: "Thu", levelAlerts: 0, offlineAlerts: 0, totalML: 0 },
  { name: "Fri", levelAlerts: 0, offlineAlerts: 0, totalML: 0 },
  { name: "Sat", levelAlerts: 0, offlineAlerts: 0, totalML: 0 },
  { name: "Sun", levelAlerts: 0, offlineAlerts: 0, totalML: 0 },
];

const activitySeries = [
  { key: "levelAlerts", color: "#9499b7", name: "Level Alerts", type: 'area' as const },
  { key: "offlineAlerts", color: "#cc0000", name: "Offline Alerts", type: 'area' as const },
  { key: "totalML", color: "#3d4468", name: "Total Volume (ML)", type: 'line' as const, yAxisId: 'right' as const },
];

// device health radar removed per request

export default function Dashboard() {
  const [, setLocation] = useLocation();
  const { isAuthenticated, isLoading: authLoading } = useAuth();

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      setLocation("/");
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
  const [, setLocation] = useLocation();
  const { isAuthenticated } = useAuth();
  const { stats: dashboardStats, loading: statsLoading } = useDashboardStats();
  const { latestReading, connected: wsConnected } = useRealtimeReadings();
  const [totalML, setTotalML] = useState<number | null>(null);
  const [tankVolumes, setTankVolumes] = useState<number[]>([]);
  const [storageStats, setStorageStats] = useState<StorageStats | null>(null);
  const [weeklyActivity, setWeeklyActivity] = useState(activityDataSeed);
  const [weeklyVolumeTrend, setWeeklyVolumeTrend] = useState<Array<{ name: string; totalML: number }>>([]);
  const [avgSignalStrength, setAvgSignalStrength] = useState<number>(0);

  useEffect(() => {
    let mounted = true;
    const fetchTotal = async () => {
      try {
        const readings = await getCalibratedLatestPerTank();
        const scopedReadings = readings.filter(r => MASVINGO_GATEWAY_IDS.has(r.gateway_id));
        const volumes = scopedReadings.map(r => (r.volume_liters || 0) / 1_000_000);
        const total = volumes.reduce((sum, v) => sum + v, 0);
        if (mounted) {
          setTankVolumes(volumes);
          setTotalML(total);
        }
      } catch (error) {
        console.error('Error fetching calibrated readings:', error);
      }
    };

    fetchTotal();
    const id = setInterval(fetchTotal, 15000);
    return () => { mounted = false; clearInterval(id); };
  }, []);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const res = await getDashboardSignalStrength(24);
        const v = Number(res?.avg_signal_strength_percent ?? 0);
        if (mounted) {
          setAvgSignalStrength(Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 0);
        }
      } catch (e) {
        console.error('Error fetching signal strength:', e);
      }
    };

    load();
    const id = setInterval(load, 30000);
    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const res = await getDashboardActivity(7);
        const days: DashboardActivityDay[] = res?.days || [];
        const next = days.map((d) => ({
          name: weekdayLabelFromIsoDate(d.date),
          levelAlerts: Number(d.level_alerts || 0),
          offlineAlerts: Number(d.offline_alerts || 0),
          totalML: 0,
        }));
        if (mounted) setWeeklyActivity(next.length ? next : activityDataSeed);
      } catch (e) {
        console.error('Error fetching dashboard activity:', e);
      }
    };
    load();
    const id = setInterval(load, 30000);
    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const res = await getDashboardVolumeTrend(7);
        const days: DashboardVolumeTrendDay[] = res?.days || [];
        const next = days.map((d) => ({
          name: weekdayLabelFromIsoDate(d.date),
          totalML: Number(d.total_ml || 0),
        }));
        if (mounted) setWeeklyVolumeTrend(next.length ? next : []);
      } catch (e) {
        console.error('Error fetching dashboard volume trend:', e);
      }
    };
    load();
    const id = setInterval(load, 30000);
    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, []);

  const weeklyActivityCombined = useMemo(() => {
    // Both endpoints return days in chronological order; align by index.
    return weeklyActivity.map((d, idx) => ({
      ...d,
      totalML: weeklyVolumeTrend[idx]?.totalML ?? d.totalML ?? 0,
    }));
  }, [weeklyActivity, weeklyVolumeTrend]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const stats = await getStorageStats();
        if (mounted) setStorageStats(stats);
      } catch (e) {
        console.error('Error fetching storage stats:', e);
        if (mounted) setStorageStats(null);
      }
    };
    load();
    const id = setInterval(load, 30000);
    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, []);

  // Gateway status state
  const [gatewayStatus, setGatewayStatus] = useState<Record<string, GatewayStatus>>({});
  const [gatewayNames, setGatewayNames] = useState<CustomNames>(() => loadGatewayNames());

  // Sync gateway names from backend on mount (for viewer accounts this returns
  // the main account's names; for regular users it returns their own saved names).
  useEffect(() => {
    if (!isAuthenticated) return;
    getUserSettings().then((s) => {
      if (s.gateway_names && Object.keys(s.gateway_names).length > 0) {
        setGatewayNames(s.gateway_names);
        localStorage.setItem('hydrocloud_gateway_names', JSON.stringify(s.gateway_names));
      }
    }).catch(() => {/* non-critical */});
  }, [isAuthenticated]);

  // Fetch gateway status
  useEffect(() => {
    const fetchGatewayStatus = async () => {
      const token = getToken();
      try {
        const res = await fetch(`${API_BASE_URL}/api/gateways/`, {
          headers: { Authorization: `Token ${token}` },
        });
        if (res.ok) {
          const rawData: GatewayStatus[] = await res.json();
          // Exclude LoRaWAN virtual gateways — they use gateway_id like LORAWAN_XXXX
          const data = rawData.filter((s: GatewayStatus) => !s.gateway_id.startsWith('LORAWAN_'));
          const statusMap: Record<string, GatewayStatus> = {};
          data.forEach(s => { statusMap[s.gateway_id] = s; });
          setGatewayStatus(statusMap);
        }
      } catch (error) {
        console.error('Error fetching gateway status:', error);
      }
    };

    fetchGatewayStatus();
    const interval = setInterval(fetchGatewayStatus, 5000);
    return () => clearInterval(interval);
  }, []);

  const pendingLogs = [
    { id: 1, name: "Log_2024_01_15.xle", date: "2024-01-15", size: "256 KB" },
    { id: 2, name: "Log_2024_01_14.xle", date: "2024-01-14", size: "312 KB" },
  ];

  // Calculate online/offline gateways based on 1-hour timeout
  const gatewayStats = useMemo(() => {
    const now = new Date();
    let online = 0;
    let offline = 0;
    GATEWAYS.forEach(gw => {
      const status = gatewayStatus[gw.id];
      const isOnline = isGatewayOnlineFromLastSeen(status?.last_seen, now);
      if (isOnline) {
        online++;
      } else {
        offline++;
      }
    });
    return { online, offline, total: GATEWAYS.length };
  }, [gatewayStatus]);

  const stats = [
    { label: "Total Districts", value: String(gatewayStats.total), change: "+0", icon: Radio, gradient: "from-[#3d4468] to-[#6c7293]", decoration: Ship },
    { label: "Online Districts", value: String(gatewayStats.online), change: gatewayStats.online > 0 ? `+${gatewayStats.online}` : "+0", icon: Wifi, gradient: "from-[#00a07a] to-[#00c896]", decoration: Gauge },
    { label: "Offline Districts", value: String(gatewayStats.offline), change: gatewayStats.offline > 0 ? `-${gatewayStats.offline}` : "+0", icon: WifiOff, gradient: "from-[#cc0000] to-[#9d0000]", decoration: CloudRain },
    { label: "Total Volume", value: totalML !== null ? `${totalML.toFixed(2)} / 35 ML` : '— / 35 ML', detail: tankVolumes.length > 0 ? tankVolumes.map(v => `${v.toFixed(2)} ML`).join(' + ') : undefined, change: "+0", icon: Cylinder, gradient: "from-[#6c7293] to-[#9499b7]", decoration: Droplets },
  ];

  const storageOuterData = useMemo(() => {
    const colors = ["#3d4468", "#6c7293", "#9499b7", "#cc0000", "#bec3cf"];
    const byGateway = storageStats?.received_bytes_by_gateway || {};
    const rows = GATEWAYS.map((gw, idx) => {
      const bytes = byGateway[gw.id] || 0;
      return {
        name: getGatewayName(gw.id, gatewayNames),
        value: Number(bytesToGb(bytes).toFixed(4)),
        color: colors[idx % colors.length],
      };
    });

    // Only compare Gateway 1 & 2 (configured in GATEWAYS)
    return rows;
  }, [storageStats, gatewayNames]);

  const storageInnerData = useMemo(() => {
    const received = storageStats?.received_total_bytes || 0;
    const total = storageStats?.total_db_bytes;
    const other = total == null ? 0 : Math.max(0, total - received);
    return [
      { name: "Received Messages", value: Number(bytesToGb(received).toFixed(4)), color: "#3d4468" },
      { name: "Other DB", value: Number(bytesToGb(other).toFixed(4)), color: "#bec3cf" },
    ];
  }, [storageStats]);

  return (
    <Layout title="Dashboard" breadcrumb="Home / Dashboard">
      <div className="space-y-6">


        {/* Stats Grid */}
        <AnimatedList className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-fade-in-up" delay={200}>
          {stats.map((stat, index) => (
            <div key={index} className={`bg-gradient-to-br ${stat.gradient} rounded-2xl p-5 relative overflow-hidden group hover:scale-[1.02] transition-transform  animate-fade-in-up`} style={{ animationDelay: `${index * 100}ms` }}>
              <stat.decoration className="w-16 h-16 text-[#9499b7]/70/10 absolute -right-2 -top-2 rotate-12 pointer-events-none" />
              <OceanWave variant="light" />
              <div className="relative z-10">
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center backdrop-blur-sm flex-shrink-0">
                    <stat.icon className="w-5 h-5 text-[#FFFDF7]" />
                  </div>
                  <span className={`text-xs font-semibold px-2.5 py-1 rounded-full flex-shrink-0 ${stat.change.startsWith('+') ? 'bg-emerald-500/30 text-[#FFFDF7]' : 'bg-rose-500/30 text-[#FFFDF7]'
                    }`}>
                    {stat.change}
                  </span>
                </div>
                <p className="text-3xl font-bold text-[#FFFDF7] mb-1 truncate">{stat.value}</p>
                <p className="text-[#FFFDF7]/80 text-sm font-medium truncate">{stat.label}</p>
              </div>
            </div>
          ))}
        </AnimatedList>

        {/* Gateway Status Cards */}
        <div className="neu-card p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-[#3d4468] flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#edf0f4] border border-[#bec3cf] flex items-center justify-center">
                <Radio className="w-4 h-4 text-[#cc0000]" />
              </div>
              District Status
            </h3>
            <Link href="/live-feed">
              <button className="text-[#cc0000] text-sm font-medium hover:underline">
                View Live Feed →
              </button>
            </Link>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            {GATEWAYS.map((gateway) => {
              const status = gatewayStatus[gateway.id];
              const now = new Date();
              const isOnline = isGatewayOnlineFromLastSeen(status?.last_seen, now);
              const lastSeenText = formatLastSeenText(status?.last_seen, now);

              return (
                <Link key={gateway.id} href="/radar-monitor">
                  <div className="p-4 rounded-xl transition-all cursor-pointer neu-card hover:neu-raised hover:scale-[1.02]">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl neu-raised flex items-center justify-center">
                          {isOnline ? (
                            <Wifi className="w-5 h-5 text-[#6c7293]" />
                          ) : (
                            <WifiOff className="w-5 h-5 text-[#cc0000]" />
                          )}
                        </div>
                        <div>
                          <p className="font-semibold text-[#3d4468]">{getGatewayName(gateway.id, gatewayNames)}</p>
                          <p className="text-xs text-[#9499b7] font-mono">{gateway.id}</p>
                        </div>
                      </div>
                      <span className={`neu-badge px-2 py-1 rounded-lg text-xs font-semibold ${isOnline ? 'text-[#6c7293]' : 'text-[#cc0000]'}`}>
                        <span className={`inline-block w-2 h-2 rounded-full mr-1.5 ${isOnline ? 'bg-emerald-400' : 'bg-[#cc0000]'}`}></span>
                        {isOnline ? 'ONLINE' : 'OFFLINE'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-[#9499b7]">{gateway.tankCount} tanks</span>
                      <span className="text-[#9499b7]/70 text-xs">Last seen: {lastSeenText}</span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Main Content Grid */}
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Left Column - Map & Charts */}
          <div className="lg:col-span-2 space-y-6">
            {/* Site Aerial View - Interactive Pan/Zoom */}
            <AerialViewer />

            {/* Weekly Activity (alerts) + Total Volume (ML) overlay */}
            <div className="animate-fade-in-up delay-300">
              <AreaStreamChart
                data={weeklyActivityCombined}
                series={activitySeries}
                title="Weekly Activity"
              />
            </div>
          </div>

          {/* Right Column - Charts & Upload */}
          <div className="space-y-6">
            {/* Storage Breakdown - Neumorphic */}
            <div className="neu-card p-6 animate-fade-in-up delay-100 hover-lift">
              <MultiLevelDonutChart
                innerData={storageInnerData}
                outerData={storageOuterData}
                title="Storage Breakdown"
                centerValue={formatBytes(storageStats?.total_db_bytes ?? null)}
                centerLabel="Database Used"
              />
            </div>

            {/* Signal Strength Gauge - Neumorphic */}
            <div className="neu-card p-6 animate-fade-in-up delay-200 hover-lift">
              <AngularGauge
                value={avgSignalStrength}
                title="Avg. Signal Strength"
                unit="%"
                thresholds={[
                  { value: 30, color: "#EF4444" },
                  { value: 60, color: "#F59E0B" },
                  { value: 100, color: "#10B981" },
                ]}
              />
            </div>

            {/* Device Health radar removed */}
          </div>
        </div>
      </div>
    </Layout>
  );
}
