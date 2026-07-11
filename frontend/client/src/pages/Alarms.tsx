/**
 * Alarms Page - Light Sky Blue Theme
 * Features: Pie chart for alarm distribution, cycle diagram, area stream chart
 */

import { useEffect, useState, useMemo } from "react";
import { useLocation, Link } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { useAlarmEvents, useDevices } from "@/hooks/useApi";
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
  Bell,
  UserPlus,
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
  { key: "levelAlerts", color: "#F59E0B", name: "Water Level Issues" },
  { key: "offlineAlerts", color: "#EF4444", name: "No Recent Data" },
];

export default function Alarms() {
  const [, setLocation] = useLocation();
  const { isAuthenticated, isViewer, isLoading: authLoading } = useAuth();
  const [filter, setFilter] = useState<"all" | "triggered" | "acknowledged">("all");
  const [searchTerm, setSearchTerm] = useState("");

  // Fetch alarm events and devices from API
  const { events: alarmEvents, loading: alarmsLoading, acknowledge, refetch } = useAlarmEvents();
  const { devices, loading: devicesLoading } = useDevices();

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
      const tankLabel = device?.name || `Tank ${event.gateway_id}`;
      const checkedStatus = event.acknowledged ? 'checked' : 'open';
      if (event.event_type === 'gateway_offline') {
        return {
          id: event.id,
          deviceName: tankLabel,
          deviceId: event.gateway_id,
          type: 'No Recent Data',
          status: event.acknowledged ? 'acknowledged' : 'triggered',
          triggeredAt: new Date(event.triggered_at).toLocaleString(),
          acknowledgedAt: event.acknowledged_at ? new Date(event.acknowledged_at).toLocaleString() : null,
          message: `${tankLabel} has not sent a recent reading.`,
          simpleTitle: 'No recent reading from this tank',
          simpleStatus: checkedStatus,
          plainMeaning: 'The dashboard is showing the last saved reading because the device has stopped reporting new data.',
          recommendedAction: 'Ask the field team to check power, network signal, and the sensor connection.',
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
      const isLow = event.event_type === 'invert_level';
      const thresholdLabel = threshold == null ? '—' : `${threshold.toFixed(2)}m`;
      const valueLabel = `${level.toFixed(2)}m`;
      const rawLabel = interpreted.mode === 'ma' ? `${event.current_value.toFixed(2)} mA` : `${event.current_value.toFixed(2)} m`;
      const percentage = Math.max(0, Math.min(100, (level / Math.max(tankHeight, 0.001)) * 100));

      return {
        id: event.id,
        deviceName: tankLabel,
        deviceId: event.gateway_id,
        type: isLow ? 'Water Level Low' : 'Water Level High',
        status: event.acknowledged ? 'acknowledged' : 'triggered',
        triggeredAt: new Date(event.triggered_at).toLocaleString(),
        acknowledgedAt: event.acknowledged_at ? new Date(event.acknowledged_at).toLocaleString() : null,
        message: isLow
          ? `${tankLabel} is below the safe operating level.`
          : `${tankLabel} is close to full supply level.`,
        simpleTitle: isLow ? 'Water level is low' : 'Water level is high',
        simpleStatus: checkedStatus,
        plainMeaning: isLow
          ? `Current level is about ${percentage.toFixed(0)}% of tank height.`
          : `Current level is about ${percentage.toFixed(0)}% of tank height.`,
        recommendedAction: isLow
          ? 'Plan supply or investigate abnormal demand/leakage.'
          : 'Watch for overflow risk and confirm pumps/valves are operating correctly.',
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

  const alarmDistribution = useMemo(() => {
    const communicationError = alarmsData.filter((alarm) => alarm.type === "No Recent Data").length;
    const levelAlarm = alarmsData.length - communicationError;
    return [
      { name: 'No Recent Data', value: communicationError, color: '#cc0000' },
      { name: 'Water Level Issue', value: levelAlarm, color: '#e67e22' },
    ];
  }, [alarmsData]);

  const alarmLifecycle = useMemo(() => {
    const open = alarmsData.filter((alarm) => alarm.status === "triggered").length;
    const checked = alarmsData.filter((alarm) => alarm.status === "acknowledged").length;
    const normal = Math.max(0, devices.length - open);
    return [
      { name: 'Needs Attention', value: open, color: '#cc0000', description: 'Still open' },
      { name: 'Checked', value: checked, color: '#e67e22', description: 'Someone has checked it' },
      { name: 'Normal', value: normal, color: '#3d4468', description: 'No current issue' },
    ];
  }, [alarmsData, devices.length]);

  const alarmTrendData = useMemo(() => {
    const counts = new Map<string, { name: string; levelAlerts: number; offlineAlerts: number }>();
    const today = new Date();
    for (let i = 6; i >= 0; i -= 1) {
      const day = new Date(today);
      day.setDate(today.getDate() - i);
      const key = day.toISOString().slice(0, 10);
      counts.set(key, { name: weekdayLabelFromIsoDate(key), levelAlerts: 0, offlineAlerts: 0 });
    }
    alarmsData.forEach((alarm) => {
      if (!alarm.triggeredAt) return;
      const date = new Date(alarm.triggeredAt);
      if (Number.isNaN(date.getTime())) return;
      const key = date.toISOString().slice(0, 10);
      const row = counts.get(key);
      if (!row) return;
      if (alarm.type === "No Recent Data") row.offlineAlerts += 1;
      else row.levelAlerts += 1;
    });
    return Array.from(counts.values());
  }, [alarmsData]);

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
      setLocation("/login");
    }
  }, [isAuthenticated, authLoading, setLocation]);

  if (authLoading || !isAuthenticated) {
    return null;
  }

  const handleAcknowledge = async (alarmId: number) => {
    try {
      await acknowledge(alarmId);
      toast.success('Marked as checked');
    } catch (error) {
      toast.error('Could not mark this alarm as checked');
    }
  };

  const triggeredCount = alarmsData.filter((a) => a.status === "triggered").length;
  const acknowledgedCount = alarmsData.filter((a) => a.status === "acknowledged").length;
  const loading = alarmsLoading || devicesLoading;

  const stats = [
    { label: "Need Attention", value: loading ? "..." : triggeredCount, change: "Open", icon: AlertTriangle, gradient: "from-[#cc0000] to-[#a30000]", decoration: AlertTriangle },
    { label: "Checked", value: loading ? "..." : acknowledgedCount, change: "Seen", icon: CheckCircle, gradient: "from-[#e67e22] to-[#c0621a]", decoration: CheckCircle },
    { label: "Total Notices", value: loading ? "..." : alarmsData.length, change: "All", icon: Bell, gradient: "from-[#6c7293] to-[#4c5270]", decoration: Bell },
    { label: "Tanks Monitored", value: loading ? "..." : devices.length, change: "Live", icon: Droplets, gradient: "from-[#10B981] to-[#059669]", decoration: Droplets },
  ];

  return (
    <Layout title="Alarms" breadcrumb="Home / Alarms">
      <div className="space-y-6">
        {/* Tab Switcher */}
        <div className="mcc-tab-bar">
          <button className="mcc-tab mcc-tab-active">
            <Bell className="w-4 h-4" />
            Alarms
          </button>
          {!isViewer && (
            <Link href="/alarm-notification-recipients">
              <button className="mcc-tab">
                <UserPlus className="w-4 h-4" />
                Alert Contacts
              </button>
            </Link>
          )}
        </div>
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
                  <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center backdrop-blur-sm flex-shrink-0">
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



        {/* Search and Filter */}
        <div className="p-4 rounded-2xl neu-card">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#9499b7]" />
              <input
                type="text"
                placeholder="Search by tank name, device number, or issue..."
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
                Needs Attention
              </button>
              <button
                onClick={() => setFilter("acknowledged")}
                className={`px-4 py-2.5 rounded-xl font-medium transition-all flex items-center gap-2 ${filter === "acknowledged"
                  ? "neu-pressed text-[#3d4468]"
                  : "neu-raised text-[#6c7293] hover:text-[#3d4468]"
                  }`}
              >
                <CloudRain className="w-4 h-4" />
                Checked
              </button>
            </div>
          </div>
        </div>

        {/* Alarms List */}
        <AnimatedList className="space-y-3" delay={200}>
          {loading ? (
            <div className="p-8 text-center text-[#9499b7]">
              <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2" />
              Loading alerts...
            </div>
          ) : filteredAlarms.length > 0 ? (
            filteredAlarms.map((alarm) => (
              <div key={alarm.id} className="p-5 rounded-2xl neu-card-sm transition-all overflow-hidden">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0 flex-1">
                    <div
                      className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 neu-pressed ${
                        alarm.status === "triggered" ? "bg-[#cc0000]/5" : "bg-emerald-500/5"
                      }`}
                    >
                      {alarm.status === "triggered" ? (
                        <AlertTriangle className="w-6 h-6 text-[#cc0000]" />
                      ) : (
                        <CheckCircle className="w-6 h-6 text-[#6c7293]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-[#3d4468]">
                        {alarm.simpleTitle}
                      </p>
                      <p className="text-sm text-[#6c7293]">
                        {alarm.deviceName} • {alarm.type}
                      </p>
                      <p className="text-sm text-[#3d4468] mt-2">{alarm.message}</p>
                      <p className="text-sm text-[#6c7293] mt-1">{alarm.plainMeaning}</p>
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-3 flex-shrink-0">
                    <div className="text-left sm:text-right min-w-0">
                      {alarm.triggeredAt && (
                        <p className="text-sm text-[#6c7293] flex items-center gap-1 sm:justify-end">
                          <Clock className="w-3 h-3 flex-shrink-0" />
                          <span className="truncate">{alarm.triggeredAt}</span>
                        </p>
                      )}
                      {alarm.status === 'acknowledged' && alarm.acknowledgedAt && (
                        <p className="text-xs text-[#6c7293] flex items-center gap-1 sm:justify-end mt-1">
                          <CheckCircle className="w-3 h-3 flex-shrink-0" />
                          <span className="truncate">Checked: {alarm.acknowledgedAt}</span>
                        </p>
                      )}
                    </div>
                    {alarm.status === "triggered" && !isViewer ? (
                      <button
                        onClick={() => handleAcknowledge(alarm.id)}
                        className="px-3 py-1.5 rounded-lg text-sm font-medium flex-shrink-0 neu-btn text-[#cc0000] hover:bg-[#cc0000]/10 transition-colors"
                      >
                        Mark as Checked
                      </button>
                    ) : (
                      <span className={`px-3 py-1.5 rounded-lg text-sm font-medium flex-shrink-0 neu-badge bg-[#edf0f4] ${alarm.status === "triggered" ? "text-[#cc0000]" : "text-[#6c7293]"}`}>
                        {alarm.status === "triggered" ? "Needs Attention" : "Checked"}
                      </span>
                    )}
                  </div>
                </div>
                <div className="mt-4 rounded-xl bg-[#edf0f4]/60 px-4 py-3">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 text-sm">
                    <span className="font-semibold text-[#3d4468]">Recommended next step:</span>
                    <span className="text-[#6c7293]">{alarm.recommendedAction}</span>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="p-12 rounded-2xl neu-card text-center">
              <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-[#edf0f4] flex items-center justify-center">
                <CloudOff className="w-8 h-8 text-[#9499b7]" />
              </div>
              <h3 className="text-xl font-semibold text-[#3d4468] mb-2">No alerts found</h3>
              <p className="text-[#6c7293]">
                {searchTerm || filter !== "all"
                  ? "Try a different search or filter."
                  : "All monitored tanks look normal right now."}
              </p>
            </div>
          )}
        </AnimatedList>

        {/* Legend */}
        <div className="p-4 rounded-2xl neu-card">
          <h4 className="text-[#3d4468] text-sm font-medium mb-3">What the statuses mean</h4>
          <div className="flex flex-wrap gap-4">
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#edf0f4]">
              <div className="w-6 h-6 rounded bg-[#edf0f4] flex items-center justify-center">
                <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
              </div>
              <span className="text-[#6c7293] text-sm">Normal means no current issue.</span>
            </div>
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg neu-flat">
              <div className="w-6 h-6 rounded bg-[#edf0f4] flex items-center justify-center">
                <AlertTriangle className="w-3.5 h-3.5 text-[#cc0000]" />
              </div>
              <span className="text-[#cc0000] text-sm font-medium">Needs attention means someone should check it.</span>
            </div>
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg neu-flat">
              <div className="w-6 h-6 rounded bg-[#edf0f4] flex items-center justify-center">
                <CheckCircle className="w-3.5 h-3.5 text-[#6c7293]" />
              </div>
              <span className="text-[#6c7293] text-sm font-medium">Checked means a user has seen and accepted the notice.</span>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
