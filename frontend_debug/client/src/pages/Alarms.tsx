/**
 * Alarms Page - Light Sky Blue Theme
 * Features: Pie chart for alarm distribution, cycle diagram, area stream chart
 */

import { useEffect, useState, useMemo } from "react";
import { useLocation, Link } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { useAlarmEvents, useDevices } from "@/hooks/useApi";
import * as api from "@/lib/api";
import Layout from "@/components/Layout";
import {
  AlertTriangle,
  CloudRain,
  CloudOff,
  CheckCircle,
  Clock,
  Search,
  WifiOff,
  X,
  ChevronRight,
  Droplets,
  Loader2,
} from "lucide-react";
import { AnimatedList } from "@/components/ui/animated-list";
import { PieChartComponent, CycleDiagram, AreaStreamChart } from "@/components/charts";
import { toast } from "sonner";

// Convert 4-20mA signal to distance D (Holykell HR2000 Radar Sensor)
// Distance mode formula: Distance = (mA - 4) × tankHeight / 16
const BLIND_ZONE = 0.2;
const DEFAULT_TANK_HEIGHT = 10;

function mAToDistance(mA: number | null, tankHeight: number = DEFAULT_TANK_HEIGHT): number {
  if (mA === null || mA === undefined) return tankHeight;
  const clampedMA = Math.max(4, Math.min(20, mA));
  return ((clampedMA - 4) / 16) * tankHeight;
}

function calculateWaterLevel(mA: number | null, tankHeight: number = DEFAULT_TANK_HEIGHT): number {
  const distance = mAToDistance(mA, tankHeight);
  const level = tankHeight - distance;
  return Math.max(0, Math.round(level * 100) / 100);
}

// Mock alarm data (no longer used - kept for reference)
const mockAlarmsData = [
  {
    id: 1,
    deviceName: "BH4 Middle Sabi",
    deviceId: "LS576041",
    type: "Communication Error",
    status: "triggered",
    triggeredAt: "2026-01-08 14:30:00",
    message: "Device has not reported in over 24 hours",
    project: "Save Catchment",
  },
  {
    id: 2,
    deviceName: "BH13 Chibuwe Water Supply Station",
    deviceId: "LS576049",
    type: "Communication Error",
    status: "triggered",
    triggeredAt: "2026-01-07 09:15:00",
    message: "Device has not reported in over 24 hours",
    project: "Save Catchment",
  },
  {
    id: 3,
    deviceName: "BH31 Middle Sabi",
    deviceId: "LS576057",
    type: "Communication Error",
    status: "triggered",
    triggeredAt: "2026-01-06 18:45:00",
    message: "Device has not reported in over 24 hours",
    project: "Save Catchment",
  },
  {
    id: 4,
    deviceName: "BH20 Musikavanhu South",
    deviceId: "LS576048",
    type: "Level Alarm",
    status: "set",
    triggeredAt: null,
    message: "High water level threshold: 5.0m",
    project: "Save Catchment",
  },
  {
    id: 5,
    deviceName: "D3B Chibuwe",
    deviceId: "LS576051",
    type: "Level Alarm",
    status: "set",
    triggeredAt: null,
    message: "Low water level threshold: 1.0m",
    project: "Save Catchment",
  },
];

// Chart data
// (previous mock chart data removed; now driven by /api/alarms/summary)

function weekdayLabelFromIsoDate(isoDate: string): string {
  // isoDate is YYYY-MM-DD
  const d = new Date(`${isoDate}T00:00:00`);
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const idx = d.getDay();
  return names[idx] || isoDate;
}

const alarmTrendSeed = [
  { name: "Mon", levelAlerts: 0, offlineAlerts: 0 },
  { name: "Tue", levelAlerts: 0, offlineAlerts: 0 },
  { name: "Wed", levelAlerts: 0, offlineAlerts: 0 },
  { name: "Thu", levelAlerts: 0, offlineAlerts: 0 },
  { name: "Fri", levelAlerts: 0, offlineAlerts: 0 },
  { name: "Sat", levelAlerts: 0, offlineAlerts: 0 },
  { name: "Sun", levelAlerts: 0, offlineAlerts: 0 },
];

const trendSeries = [
  { key: "levelAlerts", color: "#F59E0B", name: "Level Alerts" },
  { key: "offlineAlerts", color: "#EF4444", name: "Offline Alerts" },
];

export default function Alarms() {
  const [, setLocation] = useLocation();
  const { isAuthenticated, isViewer, isLoading: authLoading } = useAuth();
  const [filter, setFilter] = useState<"all" | "triggered" | "acknowledged">("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [summary, setSummary] = useState<api.AlarmsSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [weeklyTrend, setWeeklyTrend] = useState(alarmTrendSeed);

  // Fetch alarm events and devices from API
  const { events: alarmEvents, loading: alarmsLoading, acknowledge, refetch } = useAlarmEvents();
  const { devices, loading: devicesLoading } = useDevices();

  // Fetch aggregated chart data
  useEffect(() => {
    let mounted = true;
    const fetchSummary = async () => {
      setSummaryLoading(true);
      try {
        const data = await api.getAlarmsSummary(7);
        if (!mounted) return;
        setSummary(data);
      } catch (e) {
        // Keep existing summary (if any) and surface a lightweight notice
        console.error('Failed to fetch alarms summary', e);
      } finally {
        if (mounted) setSummaryLoading(false);
      }
    };

    fetchSummary();
    const intervalId = window.setInterval(fetchSummary, 30_000);
    return () => {
      mounted = false;
      window.clearInterval(intervalId);
    };
  }, []);

  // Fetch weekly alarm trend (same logic as Dashboard weekly activity)
  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const res = await api.getDashboardActivity(7);
        const days = res?.days || [];
        const next = days.map((d) => ({
          name: weekdayLabelFromIsoDate(d.date),
          levelAlerts: Number(d.level_alerts || 0),
          offlineAlerts: Number(d.offline_alerts || 0),
        }));
        if (mounted) setWeeklyTrend(next.length ? next : alarmTrendSeed);
      } catch (e) {
        console.error('Failed to fetch weekly alarm trend', e);
        if (mounted) setWeeklyTrend(alarmTrendSeed);
      }
    };

    load();
    const id = window.setInterval(load, 30_000);
    return () => {
      mounted = false;
      window.clearInterval(id);
    };
  }, []);

  const alarmDistribution = useMemo(() => {
    const communicationError = summary?.distribution?.communication_error ?? 0;
    const levelAlarm = summary?.distribution?.level_alarm ?? 0;
    return [
      { name: 'Communication Error', value: communicationError, color: '#EF4444' },
      { name: 'Level Alarm', value: levelAlarm, color: '#F59E0B' },
    ];
  }, [summary]);

  const alarmLifecycle = useMemo(() => {
    const totalDevices = summary?.lifecycle?.total_devices ?? devices.length;
    const triggeredDevices = summary?.lifecycle?.triggered_devices ?? 0;
    const activeDevices = summary?.lifecycle?.resolved_recent_devices ?? 0;
    const resolvedDevices = summary?.lifecycle?.historical_devices ?? 0;
    const monitoringDevices =
      summary?.lifecycle?.monitoring_devices ?? Math.max(0, totalDevices - (triggeredDevices + activeDevices + resolvedDevices));

    return [
      { name: 'Triggered', value: triggeredDevices, color: '#EF4444', description: 'Unacknowledged' },
      { name: 'Active', value: activeDevices, color: '#F59E0B', description: 'Acknowledged recently' },
      { name: 'Resolved', value: resolvedDevices, color: '#10B981', description: 'Acknowledged (older)' },
      { name: 'Monitoring', value: monitoringDevices, color: '#0C9AE2', description: 'No alarms' },
    ];
  }, [summary, devices.length]);

  const alarmTrendData = weeklyTrend;

  // Create a device lookup map
  const deviceMap = useMemo(() => {
    const map = new Map<number, (typeof devices)[number]>();
    if (devices && devices.length > 0) {
      devices.forEach(d => map.set(d.id, d));
    }
    return map;
  }, [devices]);

  // Transform API alarm events to display format
  const alarmsData = useMemo(() => {
    if (!alarmEvents || !Array.isArray(alarmEvents)) {
      return [];
    }

    const getTankHeight = (device: (typeof devices)[number] | undefined, aiSource: string): number => {
      if (!device) return DEFAULT_TANK_HEIGHT;
      if (aiSource === 'AI1') return device.ai1_tank_height ?? DEFAULT_TANK_HEIGHT;
      if (aiSource === 'AI2') return device.ai2_tank_height ?? DEFAULT_TANK_HEIGHT;
      if (aiSource === 'AI3') return device.ai3_tank_height ?? DEFAULT_TANK_HEIGHT;
      return DEFAULT_TANK_HEIGHT;
    };

    const getThreshold = (
      device: (typeof devices)[number] | undefined,
      aiSource: string,
      eventType: 'invert_level' | 'full_supply' | 'gateway_offline'
    ): number | null => {
      if (!device) return null;
      if (eventType === 'gateway_offline') return null;
      if (aiSource === 'AI1') return eventType === 'invert_level' ? device.ai1_invert_level_alarm : device.ai1_full_supply_alarm;
      if (aiSource === 'AI2') return eventType === 'invert_level' ? device.ai2_invert_level_alarm : device.ai2_full_supply_alarm;
      if (aiSource === 'AI3') return eventType === 'invert_level' ? device.ai3_invert_level_alarm : device.ai3_full_supply_alarm;
      return null;
    };

    const interpretLevelMeters = (rawValue: number, tankHeight: number): { levelMeters: number; mode: 'meters' | 'ma' } => {
      // Heuristic:
      // - If value is in the classic 4-20 range, treat as mA.
      // - Otherwise, if it looks like a plausible level (0..tankHeight+0.5), treat as meters.
      // - Fallback to mA conversion.
      if (rawValue >= 4 && rawValue <= 20) {
        return { levelMeters: calculateWaterLevel(rawValue, tankHeight), mode: 'ma' };
      }
      if (rawValue >= 0 && rawValue <= tankHeight + 0.5) {
        return { levelMeters: Math.max(0, Math.round(rawValue * 100) / 100), mode: 'meters' };
      }
      return { levelMeters: calculateWaterLevel(rawValue, tankHeight), mode: 'ma' };
    };

    return alarmEvents.map(event => {
      const device = deviceMap.get(event.device);
      if (event.event_type === 'gateway_offline') {
        return {
          id: event.id,
          deviceName: device?.name || `District ${event.gateway_id}`,
          deviceId: event.gateway_id,
          type: 'District Offline',
          status: event.acknowledged ? 'acknowledged' : 'triggered',
          triggeredAt: new Date(event.triggered_at).toLocaleString(),
          acknowledgedAt: event.acknowledged_at ? new Date(event.acknowledged_at).toLocaleString() : null,
          message: `OFFLINE • District ${event.gateway_id} is not sending data`,
          details: {
            aiSource: 'SYS',
            condition: 'OFFLINE',
            tankHeight: 0,
            levelMeters: null,
            rawValue: event.current_value,
            rawMode: 'meters' as const,
            threshold: null,
          },
          project: 'Main Project',
        };
      }

      const tankHeight = getTankHeight(device, event.ai_source);
      const threshold = getThreshold(device, event.ai_source, event.event_type);
      const interpreted = interpretLevelMeters(event.current_value, tankHeight);
      const level = interpreted.levelMeters;

      const condition = event.event_type === 'invert_level' ? 'LOW' : 'HIGH';
      const thresholdLabel = threshold == null ? '—' : `${threshold.toFixed(2)}m`;
      const valueLabel = `${level.toFixed(2)}m`;
      const rawLabel = interpreted.mode === 'ma' ? `${event.current_value.toFixed(2)} mA` : `${event.current_value.toFixed(2)} m`;

      return {
        id: event.id,
        deviceName: device?.name || `Device ${event.device}`,
        deviceId: event.gateway_id,
        type: event.event_type === 'invert_level' ? 'Invert (Low) Alarm' : 'Full Supply (High) Alarm',
        status: event.acknowledged ? 'acknowledged' : 'triggered',
        triggeredAt: new Date(event.triggered_at).toLocaleString(),
        acknowledgedAt: event.acknowledged_at ? new Date(event.acknowledged_at).toLocaleString() : null,
        message: `${event.ai_source} • ${condition} • Value ${valueLabel} (raw ${rawLabel}) • Threshold ${thresholdLabel}`,
        details: {
          aiSource: event.ai_source,
          condition,
          tankHeight,
          levelMeters: level,
          rawValue: event.current_value,
          rawMode: interpreted.mode,
          threshold,
        },
        project: 'Main Project',
      };
    });
  }, [alarmEvents, deviceMap]);

  const filteredAlarms = useMemo(() => {
    return alarmsData.filter((alarm) => {
      const matchesFilter = filter === "all" || alarm.status === filter;
      const matchesSearch =
        alarm.deviceName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        alarm.deviceId.toLowerCase().includes(searchTerm.toLowerCase()) ||
        alarm.type.toLowerCase().includes(searchTerm.toLowerCase());
      return matchesFilter && matchesSearch;
    });
  }, [alarmsData, filter, searchTerm]);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      setLocation("/");
    }
  }, [isAuthenticated, authLoading, setLocation]);

  if (authLoading || !isAuthenticated) {
    return null;
  }

  const handleAcknowledge = async (alarmId: number) => {
    try {
      await acknowledge(alarmId);
      toast.success('Alarm acknowledged');
    } catch (error) {
      toast.error('Failed to acknowledge alarm');
    }
  };

  const triggeredCount = alarmsData.filter((a) => a.status === "triggered").length;
  const acknowledgedCount = alarmsData.filter((a) => a.status === "acknowledged").length;
  const loading = alarmsLoading || devicesLoading;

  const stats = [
    { label: "Triggered Alarms", value: loading ? "..." : triggeredCount, change: "+0", icon: AlertTriangle, gradient: "from-[#EF4444] to-[#DC2626]", decoration: AlertTriangle },
    { label: "Acknowledged", value: loading ? "..." : acknowledgedCount, change: "+0", icon: CloudRain, gradient: "from-[#F59E0B] to-[#EA580C]", decoration: CloudRain },
    { label: "Total Alarms", value: loading ? "..." : alarmsData.length, change: "+0", icon: Droplets, gradient: "from-[#6c7293] to-[#9499b7]", decoration: Droplets },
    { label: "Devices", value: loading ? "..." : devices.length, change: "+0", icon: CheckCircle, gradient: "from-[#10B981] to-[#059669]", decoration: CheckCircle },
  ];

  return (
    <Layout title="Alarms" breadcrumb="Home / Alarms">
      <div className="space-y-6">
        {/* Stats Cards */}
        <AnimatedList className="grid grid-cols-2 lg:grid-cols-4 gap-4" delay={200}>
          {stats.map((stat, index) => (
            <div key={index} className={`bg-gradient-to-br ${stat.gradient} rounded-2xl p-5 relative overflow-hidden group hover:scale-[1.02] transition-transform  animate-fade-in-up hover-lift`} style={{ animationDelay: `${index * 100}ms` }}>
              <stat.decoration className="w-16 h-16 text-[#FFFDF7]/10 absolute -right-2 -top-2 rotate-12 pointer-events-none" />
              <div className="absolute bottom-0 left-0 right-0 h-12 opacity-20 pointer-events-none">
                <svg viewBox="0 0 400 100" className="w-full h-full" preserveAspectRatio="none">
                  <path d="M0,50 C100,80 200,20 400,50 L400,100 L0,100 Z" fill="white" />
                </svg>
              </div>
              <div className="relative z-10">
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-500/30 flex items-center justify-center backdrop-blur-sm flex-shrink-0">
                    <stat.icon className="w-5 h-5 text-[#FFFDF7]" />
                  </div>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full flex-shrink-0 bg-white/20 text-[#FFFDF7]">
                    {stat.change}
                  </span>
                </div>
                <p className="text-3xl font-bold text-[#FFFDF7] mb-1 truncate">{stat.value}</p>
                <p className="text-[#FFFDF7]/80 text-sm font-medium truncate">{stat.label}</p>
              </div>
            </div>
          ))}
        </AnimatedList>

        {/* Charts Row */}
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="neu-card p-6 animate-fade-in-up hover-lift" style={{ animationDelay: '400ms' }}>
            <PieChartComponent
              data={alarmDistribution}
              title="Alarm Types Distribution"
              innerRadius={40}
            />
          </div>
          <div className="neu-card p-6 animate-fade-in-up hover-lift" style={{ animationDelay: '500ms' }}>
            <CycleDiagram
              data={alarmLifecycle}
              title="Alarm Lifecycle"
              centerLabel="Total Devices"
            />
          </div>
          <div className="neu-card p-6 animate-fade-in-up hover-lift" style={{ animationDelay: '600ms' }}>
            <AreaStreamChart
              data={alarmTrendData}
              series={trendSeries}
              title="Weekly Alarm Trend"
            />
          </div>
        </div>

        {/* Search and Filter */}
        <div className="p-4 rounded-2xl neu-card">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#9499b7]" />
              <input
                type="text"
                placeholder="Search alarms by device, serial number, or type..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-12 pr-4 py-3 rounded-xl neu-input text-[#3d4468] placeholder-[#9499b7] transition-all outline-none"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm("")}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-[#9499b7]/70 hover:text-[#3d4468]"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setFilter("all")}
                className={`px-4 py-2.5 rounded-xl font-medium transition-all ${filter === "all"
                  ? "neu-pressed neu-accent-blue text-[#FFFDF7]"
                  : "neu-raised text-[#6c7293] hover:text-[#cc0000]"
                  }`}
              >
                All
              </button>
              <button
                onClick={() => setFilter("triggered")}
                className={`px-4 py-2.5 rounded-xl font-medium transition-all flex items-center gap-2 ${filter === "triggered"
                  ? "neu-pressed text-[#cc0000]"
                  : "neu-raised text-[#6c7293] hover:text-[#cc0000]"
                  }`}
              >
                <AlertTriangle className="w-4 h-4" />
                Triggered
              </button>
              <button
                onClick={() => setFilter("acknowledged")}
                className={`px-4 py-2.5 rounded-xl font-medium transition-all flex items-center gap-2 ${filter === "acknowledged"
                  ? "neu-pressed text-[#3d4468]"
                  : "neu-raised text-[#6c7293] hover:text-[#3d4468]"
                  }`}
              >
                <CloudRain className="w-4 h-4" />
                Acknowledged
              </button>
            </div>
          </div>
        </div>

        {/* Alarms List */}
        <AnimatedList className="space-y-3" delay={200}>
          {loading ? (
            <div className="p-8 text-center text-[#9499b7]">
              <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2" />
              Loading alarms...
            </div>
          ) : filteredAlarms.length > 0 ? (
            filteredAlarms.map((alarm) => (
              <div key={alarm.id} className="p-5 rounded-2xl neu-card-sm  transition-all overflow-hidden">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0 flex-1">
                    <div
                      className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 neu-pressed"
                    >
                      {alarm.status === "triggered" ? (
                        <AlertTriangle className="w-6 h-6 text-[#cc0000]" />
                      ) : (
                        <CheckCircle className="w-6 h-6 text-[#6c7293]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-[#3d4468] truncate">
                        {alarm.deviceName}
                      </p>
                      <p className="text-sm text-[#6c7293] truncate">
                        {alarm.deviceId} • {alarm.type}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 flex-shrink-0">
                    <div className="text-right hidden sm:block min-w-0">
                      <p className="text-[#3d4468] font-medium truncate">{alarm.message}</p>
                      {alarm.triggeredAt && (
                        <p className="text-sm text-[#6c7293] flex items-center gap-1 justify-end">
                          <Clock className="w-3 h-3 flex-shrink-0" />
                          <span className="truncate">{alarm.triggeredAt}</span>
                        </p>
                      )}
                      {alarm.status === 'acknowledged' && alarm.acknowledgedAt && (
                        <p className="text-xs text-[#6c7293] flex items-center gap-1 justify-end mt-1">
                          <CheckCircle className="w-3 h-3 flex-shrink-0" />
                          <span className="truncate">Ack: {alarm.acknowledgedAt}</span>
                        </p>
                      )}
                    </div>
                    {alarm.status === "triggered" && !isViewer ? (
                      <button
                        onClick={() => handleAcknowledge(alarm.id)}
                        className="px-3 py-1.5 rounded-lg text-sm font-medium flex-shrink-0 neu-btn text-[#cc0000] hover:bg-[#cc0000]/10 transition-colors"
                      >
                        Acknowledge
                      </button>
                    ) : (
                      <span className={`px-3 py-1.5 rounded-lg text-sm font-medium flex-shrink-0 neu-badge bg-[#edf0f4] ${alarm.status === "triggered" ? "text-rose-500" : "text-[#6c7293]"}`}>
                        {alarm.status === "triggered" ? "Triggered" : "Acknowledged"}
                      </span>
                    )}
                  </div>
                </div>
                <div className="mt-3 pl-16 ml-6 border-l-2 border-[#bec3cf]/30 py-1">
                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="px-2 py-1 rounded-lg neu-badge text-[#6c7293]">
                      {alarm.details.aiSource}
                    </span>
                    <span className={`px-2 py-1 rounded-lg neu-badge ${alarm.details.condition === 'LOW' ? 'text-[#cc0000]' : 'text-[#6c7293]'}`}>
                      {alarm.details.condition}
                    </span>
                    <span className="px-2 py-1 rounded-lg bg-[#edf0f4] text-[#6c7293]">
                      Level: {alarm.details.levelMeters == null ? '—' : `${alarm.details.levelMeters.toFixed(2)}m`}
                    </span>
                    <span className="px-2 py-1 rounded-lg bg-[#edf0f4] text-[#6c7293]">
                      Threshold: {alarm.details.threshold == null ? '—' : `${alarm.details.threshold.toFixed(2)}m`}
                    </span>
                    <span className="px-2 py-1 rounded-lg bg-[#edf0f4] text-[#6c7293]">
                      Tank H: {alarm.details.tankHeight.toFixed(2)}m
                    </span>
                    <span className="px-2 py-1 rounded-lg bg-[#edf0f4] text-[#6c7293]">
                      Raw: {alarm.details.rawMode === 'ma' ? `${alarm.details.rawValue.toFixed(2)} mA` : `${alarm.details.rawValue.toFixed(2)} m`}
                    </span>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="p-12 rounded-2xl neu-card text-center">
              <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-[#edf0f4] flex items-center justify-center">
                <CloudOff className="w-8 h-8 text-[#9499b7]" />
              </div>
              <h3 className="text-xl font-semibold text-[#3d4468] mb-2">No Alarms Found</h3>
              <p className="text-[#6c7293]">
                {searchTerm || filter !== "all"
                  ? "Try adjusting your search or filter criteria"
                  : "All your devices are operating normally"}
              </p>
            </div>
          )}
        </AnimatedList>

        {/* Legend */}
        <div className="p-4 rounded-2xl neu-card">
          <h4 className="text-[#3d4468] text-sm font-medium mb-3">Alarm Status Legend</h4>
          <div className="flex flex-wrap gap-4">
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#edf0f4]">
              <div className="w-6 h-6 rounded bg-[#edf0f4] flex items-center justify-center">
                <CloudRain className="w-3.5 h-3.5 text-[#9499b7]" />
              </div>
              <span className="text-[#6c7293] text-sm">No Alarm Set Up</span>
            </div>
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg neu-flat">
              <div className="w-6 h-6 rounded bg-[#edf0f4] flex items-center justify-center">
                <CloudRain className="w-3.5 h-3.5 text-[#6c7293]" />
              </div>
              <span className="text-[#6c7293] text-sm font-medium">Alarm Set Up (Active)</span>
            </div>
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg neu-flat">
              <div className="w-6 h-6 rounded bg-[#edf0f4] flex items-center justify-center">
                <AlertTriangle className="w-3.5 h-3.5 text-[#cc0000]" />
              </div>
              <span className="text-[#cc0000] text-sm font-medium">Alarm Triggered</span>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
