/**
 * Admin Dashboard Page - Light Sky Blue Theme
 * Design: Clean white cards with ocean blue accents
 */

import { useEffect, useMemo, useState } from "react";
import { useLocation, Link } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import AdminLayout from "@/components/AdminLayout";
import { OceanWave } from "@/components/ui/ocean-wave";
import {
  Waves,
  Container,
  Gauge,
  CloudRain,
  TrendingUp,
  TrendingDown,
  Clock,
  ChevronRight,
  Activity,
  Droplets,
  Umbrella,
  Globe,
  AlertTriangle,
  Bell,
  Loader2,
} from "lucide-react";
import { AnimatedList } from "@/components/ui/animated-list";
import {
  MultiLevelDonutChart,
  AreaStreamChart,
  RadarChartComponent,
  CycleDiagram,
  AngularGauge,
} from "@/components/charts";
import * as api from "@/lib/api";
import { toast } from "sonner";

// Storage helpers (match user dashboard)
const GATEWAYS = [
  { id: '9YA123F0TFZ69A7T', defaultName: 'Gateway 1' },
  { id: 'AZ805X1845U5C7DL', defaultName: 'Gateway 2' },
];

const GATEWAY_NAMES_KEY = 'hydrocloud_gateway_names';
type CustomNames = Record<string, string>;

function loadGatewayNames(): CustomNames {
  try {
    const stored = localStorage.getItem(GATEWAY_NAMES_KEY);
    return stored ? JSON.parse(stored) : {};
  } catch {
    return {};
  }
}

function getGatewayName(gatewayId: string, customNames: CustomNames): string {
  if (customNames[gatewayId]) return customNames[gatewayId];
  const gateway = GATEWAYS.find(g => g.id === gatewayId);
  return gateway?.defaultName || gatewayId;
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

const activityDataSeed = [
  { name: "Mon", levelAlerts: 0, offlineAlerts: 0 },
  { name: "Tue", levelAlerts: 0, offlineAlerts: 0 },
  { name: "Wed", levelAlerts: 0, offlineAlerts: 0 },
  { name: "Thu", levelAlerts: 0, offlineAlerts: 0 },
  { name: "Fri", levelAlerts: 0, offlineAlerts: 0 },
  { name: "Sat", levelAlerts: 0, offlineAlerts: 0 },
  { name: "Sun", levelAlerts: 0, offlineAlerts: 0 },
];

const activitySeries = [
  { key: "levelAlerts", color: "#9499b7", name: "Level Alerts" },
  { key: "offlineAlerts", color: "#cc0000", name: "Offline Alerts" },
];

function weekdayLabelFromIsoDate(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00`);
  return date.toLocaleDateString("en-US", { weekday: "short" });
}

export default function AdminDashboard() {
  const [, setLocation] = useLocation();
  const { isAuthenticated, user, logout } = useAuth();
  const [stats, setStats] = useState<api.AdminDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [activityData, setActivityData] = useState(activityDataSeed);
  const [storageStats, setStorageStats] = useState<api.StorageStats | null>(null);
  const [gatewayNames] = useState<CustomNames>(() => loadGatewayNames());
  const [avgSignalStrength, setAvgSignalStrength] = useState(0);

  useEffect(() => {
    if (!isAuthenticated || !user?.isAdmin) {
      // Force logout and redirect to login if not admin
      logout();
      setLocation("/");
    }
  }, [isAuthenticated, user, logout, setLocation]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const res = await api.getDashboardSignalStrength(24);
        const v = Number(res?.avg_signal_strength_percent ?? 0);
        if (mounted) {
          setAvgSignalStrength(Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 0);
        }
      } catch {
        if (mounted) setAvgSignalStrength(0);
      }
    };

    if (isAuthenticated && user?.isAdmin) {
      load();
      const id = window.setInterval(load, 30000);
      return () => {
        mounted = false;
        window.clearInterval(id);
      };
    }

    return () => {
      mounted = false;
    };
  }, [isAuthenticated, user]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const stats = await api.getStorageStats();
        if (mounted) setStorageStats(stats);
      } catch {
        if (mounted) setStorageStats(null);
      }
    };
    if (isAuthenticated && user?.isAdmin) {
      load();
      const id = window.setInterval(load, 30000);
      return () => {
        mounted = false;
        window.clearInterval(id);
      };
    }
    return () => {
      mounted = false;
    };
  }, [isAuthenticated, user]);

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

  useEffect(() => {
    const fetchStats = async (isSilent = false) => {
      try {
        if (!isSilent) {
          setLoading(true);
        }
        const data = await api.getAdminDashboardStats();
        setStats(data);
      } catch (error: any) {
        console.error('Failed to fetch admin stats:', error);
        toast.error('Failed to load dashboard data');
        // If unauthorized, logout and redirect to login
        if (error?.status === 401 || error?.status === 403) {
          logout();
          setLocation("/");
        }
      } finally {
        if (!isSilent) {
          setLoading(false);
        }
      }
    };

    if (isAuthenticated && user?.isAdmin) {
      fetchStats();
      // Refresh every 30 seconds
      const interval = setInterval(() => fetchStats(true), 30000);
      return () => clearInterval(interval);
    }
  }, [isAuthenticated, user, logout, setLocation]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const res = await api.getDashboardActivity(7);
        const days: api.DashboardActivityDay[] = res?.days || [];
        const next = days.map((d) => ({
          name: weekdayLabelFromIsoDate(d.date),
          levelAlerts: Number(d.level_alerts || 0),
          offlineAlerts: Number(d.offline_alerts || 0),
        }));
        if (mounted) setActivityData(next.length ? next : activityDataSeed);
      } catch {
        if (mounted) setActivityData(activityDataSeed);
      }
    };

    if (isAuthenticated && user?.isAdmin) {
      load();
      const id = window.setInterval(load, 30000);
      return () => {
        mounted = false;
        window.clearInterval(id);
      };
    }

    return () => {
      mounted = false;
    };
  }, [isAuthenticated, user]);

  if (!isAuthenticated || !user?.isAdmin) {
    return null;
  }

  if (loading) {
    return (
      <AdminLayout title="Admin Dashboard">
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="flex items-center gap-3 text-[#3d4468]">
            <Loader2 className="w-8 h-8 animate-spin text-[#cc0000]" />
            <span className="text-sm">Loading dashboard...</span>
          </div>
        </div>
      </AdminLayout>
    );
  }

  const statsCards = [
    { 
      label: "Total Users", 
      value: stats?.total_users.toString() || "0", 
      change: stats?.new_users ? `+${stats.new_users}` : "+0", 
      icon: Waves, 
      gradient: "from-[#3d4468] to-[#6c7293]",
      decoration: Waves 
    },
    { 
      label: "Total Devices", 
      value: stats?.total_devices.toString() || "0", 
      change: "+0", 
      icon: Gauge, 
      gradient: "from-[#6c7293] to-[#9499b7]",
      decoration: Gauge 
    },
    { 
      label: "Active Alarms", 
      value: stats?.active_alarms.toString() || "0", 
      change: "-0", 
      icon: CloudRain, 
      gradient: "from-[#cc0000] to-[#9d0000]",
      decoration: CloudRain 
    },
  ];

  return (
    <AdminLayout title="Admin Dashboard">
      <div className="space-y-6">
        {/* Welcome removed as requested */}

        {/* Stats Grid */}
        <AnimatedList className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-fade-in-up" delay={200}>
          {statsCards.map((stat, index) => (
            <div key={index} className={`bg-gradient-to-br ${stat.gradient} rounded-2xl p-5 relative overflow-hidden group hover:scale-[1.02] transition-transform  animate-fade-in-up hover-lift`} style={{ animationDelay: `${index * 100}ms` }}>
              <stat.decoration className="w-16 h-16 text-[#FFFDF7]/10 absolute -right-2 -top-2 rotate-12 pointer-events-none" />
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

        {/* Charts Row 1 - Neumorphic */}
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="neu-card p-6 animate-fade-in-up hover-lift" style={{ animationDelay: '400ms' }}>
            <MultiLevelDonutChart
              innerData={storageInnerData}
              outerData={storageOuterData}
              title="Storage Breakdown"
              centerValue={formatBytes(storageStats?.total_db_bytes ?? null)}
              centerLabel="Database Used"
            />
          </div>
          <div className="neu-card p-6 animate-fade-in-up hover-lift" style={{ animationDelay: '500ms' }}>
            <CycleDiagram
              data={[
                { name: "Admin", value: stats?.user_distribution.admin || 0, color: "#cc0000", description: "Admin users" },
                { name: "Regular", value: stats?.user_distribution.regular || 0, color: "#6c7293", description: "Regular users" },
              ]}
              title="User Distribution"
              centerLabel="Total Users"
            />
          </div>
        </div>

        {/* Charts Row 2 - Neumorphic */}
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="neu-card p-6 animate-fade-in-up hover-lift" style={{ animationDelay: '700ms' }}>
            <AreaStreamChart
              data={activityData}
              series={activitySeries}
              title="System Activity (Last 7 Days)"
            />
          </div>
          <div className="neu-card p-6 animate-fade-in-up hover-lift" style={{ animationDelay: '800ms' }}>
            <AngularGauge
              value={avgSignalStrength}
              title="Avg. Signal Strength"
              unit="%"
              thresholds={[
                { value: 95, color: "#EF4444" },
                { value: 99, color: "#F59E0B" },
                { value: 100, color: "#10B981" },
              ]}
            />
          </div>
        </div>

        {/* CPU Usage Gauge Row - Neumorphic */}
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="neu-card p-6 animate-fade-in-up hover-lift" style={{ animationDelay: '900ms' }}>
            <AngularGauge
              value={45}
              title="CPU Usage"
              unit="%"
              thresholds={[
                { value: 60, color: "#10B981" },
                { value: 80, color: "#F59E0B" },
                { value: 100, color: "#EF4444" },
              ]}
            />
          </div>
        </div>

        {/* Recent Activity - Neumorphic */}
        <div className="grid lg:grid-cols-2 gap-6">
          {/* Recent Users */}
          <div className="neu-card p-6 animate-fade-in-up" style={{ animationDelay: '1000ms' }}>
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold text-[#3d4468] flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#edf0f4] border border-[#bec3cf] flex items-center justify-center">
                  <Waves className="w-4 h-4 text-[#6c7293]" />
                </div>
                Recent Users
              </h3>
              <Link href="/admin/users">
                <button className="text-[#cc0000] text-sm font-medium hover:underline flex items-center gap-1">
                  View All <ChevronRight className="w-4 h-4" />
                </button>
              </Link>
            </div>
            <AnimatedList className="space-y-3" delay={200}>
              {stats?.recent_users && stats.recent_users.length > 0 ? (
                stats.recent_users.map((user, index) => (
                  <div key={user.id} className="flex items-center justify-between p-3 rounded-xl neu-card-sm hover:scale-[1.01] transition-all gap-3 overflow-hidden">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-10 h-10 rounded-xl bg-[#edf0f4] border border-[#bec3cf] flex items-center justify-center text-[#6c7293] font-semibold flex-shrink-0">
                        {(user.first_name || user.username).charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[#3d4468] font-medium text-sm truncate">
                          {user.first_name && user.last_name ? `${user.first_name} ${user.last_name}` : user.username}
                        </p>
                        <p className="text-[#9499b7] text-xs truncate">{user.email}</p>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <span className={`px-2 py-1 rounded-lg text-xs font-medium neu-badge ${user.is_staff ? "text-[#6c7293]" : "text-[#6c7293]"}`}>
                        {user.is_staff ? "Admin" : "User"}
                      </span>
                      <p className="text-[#9499b7]/70 text-xs mt-1 flex items-center gap-1 justify-end">
                        <Clock className="w-3 h-3" />
                        {new Date(user.date_joined).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-[#9499b7] text-sm text-center py-4">No recent users</p>
              )}
            </AnimatedList>
          </div>

          {/* Recent Alarms - Neumorphic */}
          <div className="neu-card p-6">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold text-[#3d4468] flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#edf0f4] border border-[#bec3cf] flex items-center justify-center">
                  <Bell className="w-4 h-4 text-[#6c7293]" />
                </div>
                Recent Alarms
              </h3>
              <Link href="/admin/alarms">
                <button className="text-[#cc0000] text-sm font-medium hover:underline flex items-center gap-1">
                  View All <ChevronRight className="w-4 h-4" />
                </button>
              </Link>
            </div>
            <AnimatedList className="space-y-3" delay={200}>
              {stats?.recent_alarms && stats.recent_alarms.length > 0 ? (
                stats.recent_alarms.map((alarm, index) => (
                  <div key={alarm.id} className="flex items-center justify-between p-3 rounded-xl neu-card-sm hover:scale-[1.01] transition-all gap-3 overflow-hidden">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${alarm.status === "triggered" ? "bg-red-100 border border-red-200" :
                        alarm.status === "active" ? "bg-[#edf0f4] border border-[#bec3cf]" : "bg-emerald-100 border border-emerald-200"
                        }`}>
                        {alarm.status === "triggered" ? (
                          <AlertTriangle className="w-5 h-5 text-red-600" />
                        ) : alarm.status === "active" ? (
                          <Clock className="w-5 h-5 text-[#6c7293]" />
                        ) : (
                          <Bell className="w-5 h-5 text-emerald-600" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[#3d4468] font-medium text-sm truncate">{alarm.device__name || alarm.device__gateway_id}</p>
                        <p className="text-[#9499b7] text-xs truncate">{alarm.alarm_type}</p>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <span className={`px-2 py-1 rounded-lg text-xs font-medium neu-badge ${alarm.status === "triggered" ? "text-red-600" :
                        alarm.status === "active" ? "text-[#6c7293]" : "text-emerald-600"
                        }`}>
                        {alarm.status}
                      </span>
                      <p className="text-[#9499b7]/70 text-xs mt-1 flex items-center gap-1 justify-end">
                        <Clock className="w-3 h-3" />
                        {new Date(alarm.triggered_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-[#9499b7] text-sm text-center py-4">No recent alarms</p>
              )}
            </AnimatedList>
          </div>
        </div>

        {/* Quick Actions - Neumorphic */}
        <div className="neu-card p-6">
          <h3 className="text-lg font-bold text-[#3d4468] flex items-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-lg bg-[#edf0f4] border border-[#bec3cf] flex items-center justify-center">
              <Droplets className="w-4 h-4 text-[#6c7293]" />
            </div>
            Quick Actions
          </h3>
          <AnimatedList className="grid grid-cols-2 md:grid-cols-4 gap-4" delay={200}>
            {[
              { label: "Add User", icon: Waves, href: "/admin/users", color: "#cc0000" },
              { label: "View Projects", icon: Container, href: "/admin/projects", color: "#3d4468" },
              { label: "Manage Devices", icon: Gauge, href: "/admin/devices", color: "#6c7293" },
              { label: "System Settings", icon: Umbrella, href: "/admin/settings", color: "#9499b7" },
            ].map((action, index) => (
              <Link key={index} href={action.href}>
                <div className="p-4 rounded-xl neu-card-sm hover:scale-[1.02] transition-all cursor-pointer group text-center">
                  <div className="w-12 h-12 mx-auto mb-3 rounded-xl bg-[#edf0f4] border border-[#bec3cf] flex items-center justify-center group-hover:scale-110 transition-all">
                    <action.icon className="w-6 h-6" style={{ color: action.color }} />
                  </div>
                  <p className="text-[#3d4468] font-medium text-sm group-hover:text-[#cc0000] transition-colors">{action.label}</p>
                </div>
              </Link>
            ))}
          </AnimatedList>
        </div>
      </div>
    </AdminLayout>
  );
}
