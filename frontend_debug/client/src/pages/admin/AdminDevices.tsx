/**
 * AdminDevices Page - Light Sky Blue Theme
 * Features: Device management with radar chart, pie chart, and gauges
 */

import { useEffect, useState, useMemo } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { useDevices } from "@/hooks/useApi";
import AdminLayout from "@/components/AdminLayout";
import { Search, Eye, Filter, Gauge, Droplet, WifiOff, Clock, Download, RefreshCw, AlertTriangle, MapPin, Wifi, Settings, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AnimatedList } from "@/components/ui/animated-list";
import { RadarChartComponent, PieChartComponent, AngularGauge, SemiCircleDonut } from "@/components/charts";
import { OceanWave } from "@/components/ui/ocean-wave";

// Device health radar removed per request

export default function AdminDevices() {
  const [, setLocation] = useLocation();
  const { isAuthenticated, user, isLoading: authLoading } = useAuth();
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");

  // Fetch devices from API
  const { devices: apiDevices, loading: devicesLoading, refetch } = useDevices();

  // Transform API devices to display format
  const devices = useMemo(() => {
    return apiDevices.map(device => ({
      id: device.gateway_id,
      numericId: device.id,
      name: device.name,
      project: 'Masvingo City Council',
      owner: "Masvingo City Council",
      status: device.is_online ? "reporting" : "offline",
      battery: 85, // Mock - would come from device telemetry
      signal: 4,   // Mock - would come from device telemetry
      lastReport: device.last_seen
        ? new Date(device.last_seen).toLocaleString('en-US', {
          month: 'numeric',
          day: 'numeric',
          year: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true
        })
        : 'Never',
      firmware: "2.202b2",
      location: device.location || 'Unknown',
      is_active: device.is_active,
    }));
  }, [apiDevices]);

  // Dynamic chart data based on real devices
  const deviceStatusData = useMemo(() => {
    const online = devices.filter(d => d.status === "reporting").length;
    const offline = devices.filter(d => d.status === "offline").length;
    return [
      { name: "Online", value: online, color: "#10B981" },
      { name: "Offline", value: offline, color: "#6B7280" },
    ];
  }, [devices]);

  useEffect(() => {
    if (!authLoading && (!isAuthenticated || !user?.isAdmin)) {
      setLocation("/");
    }
  }, [isAuthenticated, user, authLoading, setLocation]);

  if (authLoading || !isAuthenticated || !user?.isAdmin) {
    return null;
  }

  const filteredDevices = devices.filter((device) => {
    const matchesSearch =
      device.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      device.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (device.project || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesFilter =
      filterStatus === "all" ||
      (filterStatus === "online" && device.status === "reporting") ||
      (filterStatus === "offline" && device.status === "offline");
    return matchesSearch && matchesFilter;
  });

  const onlineDevices = devices.filter((d) => d.status === "reporting").length;
  const offlineDevices = devices.filter((d) => d.status === "offline").length;
  const avgBattery = devices.length > 0
    ? Math.round(devices.reduce((sum, d) => sum + d.battery, 0) / devices.length)
    : 0;

  const getBatteryColor = (level: number) => {
    if (level > 50) return "text-[#10B981]";
    if (level > 20) return "text-[#F59E0B]";
    return "text-[#EF4444]";
  };

  const handleRefresh = () => {
    refetch();
    toast.info("Refreshing device status...");
  };

  const stats = [
    { label: "Total Devices", value: devicesLoading ? "..." : String(devices.length), change: "+0", icon: Gauge, gradient: "from-[#6c7293] to-[#9499b7]", decoration: Gauge },
    { label: "Online", value: devicesLoading ? "..." : String(onlineDevices), change: "+0", icon: Droplet, gradient: "from-[#10B981] to-[#059669]", decoration: Droplet },
    { label: "Offline", value: devicesLoading ? "..." : String(offlineDevices), change: "+0", icon: WifiOff, gradient: "from-[#F59E0B] to-[#EA580C]", decoration: WifiOff },
  ];

  return (
    <AdminLayout title="Device Management">
      <div className="space-y-6">
        {/* Page Header */}
        <div>
          <p className="text-[#6c7293] text-sm">Monitor and manage all system devices</p>
        </div>

        {/* Stats Cards */}
        <AnimatedList className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-fade-in-up" delay={200}>
          {stats.map((stat, index) => (
            <div key={index} className={`bg-gradient-to-br ${stat.gradient} rounded-2xl p-5 relative overflow-hidden group hover:scale-[1.02] transition-transform  animate-fade-in-up`} style={{ animationDelay: `${index * 100}ms` }}>
              <stat.decoration className="w-16 h-16 text-[#FFFDF7]/10 absolute -right-2 -top-2 rotate-12 pointer-events-none" />
              <OceanWave variant="light" />
              <div className="relative z-10">
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-cyan-500/30 flex items-center justify-center backdrop-blur-sm flex-shrink-0">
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

        {/* Search & Filters */}
        <div className="flex flex-col md:flex-row gap-4">
          <div className="flex-1 relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#9499b7]/70" />
            <input
              type="text"
              placeholder="Search devices by name, ID, or project..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-12 pr-4 py-3 rounded-xl neu-input text-[#3d4468] placeholder-gray-400 transition-all outline-none"
            />
          </div>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-4 py-3 rounded-xl neu-input text-[#3d4468] transition-all outline-none w-full md:w-auto"
          >
            <option value="all">All Status</option>
            <option value="online">Online</option>
            <option value="offline">Offline</option>
          </select>
          <button
            onClick={handleRefresh}
            disabled={devicesLoading}
            className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl neu-btn neu-accent-teal text-[#FFFDF7] transition-all w-full md:w-auto disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${devicesLoading ? 'animate-spin' : ''}`} />
            {devicesLoading ? 'Loading...' : 'Refresh'}
          </button>
        </div>

        {/* Devices Table */}
        <div className="rounded-2xl neu-card overflow-hidden">
          {devicesLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
              <span className="ml-3 text-[#9499b7]">Loading devices...</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b bg-[#e0e5ec]/50">
                    <th className="px-6 py-4 text-left text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                      Device
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                      Project
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                      Status
                    </th>
                    {/* Battery and Signal columns removed per request */}
                    <th className="px-6 py-4 text-left text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                      Last Report
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                      Location
                    </th>
                    <th className="px-6 py-4 text-right text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="">
                  <AnimatedList delay={200} asFragment>
                    {filteredDevices.map((device) => (
                      <tr key={device.id} className="hover:bg-[#e0e5ec]/50 transition-all">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 neu-raised`}
                            >
                              <Gauge
                                className={`w-5 h-5 ${device.status === "reporting" ? "text-[#6c7293]" : "text-[#cc0000]"
                                  }`}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-[#3d4468] font-medium truncate">{device.name}</p>
                              <p className="text-[#9499b7] text-sm truncate">{device.id} • FW {device.firmware}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <p className="text-[#3d4468] truncate">{device.project}</p>
                          <p className="text-[#9499b7]/70 text-sm truncate">{device.owner}</p>
                        </td>
                        <td className="px-6 py-4">
                          <span
                            className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-medium neu-badge w-fit ${device.status === "reporting"
                              ? "text-[#6c7293]"
                              : "text-[#cc0000]"
                              }`}
                          >
                            {device.status === "reporting" ? (
                              <Wifi className="w-3 h-3 mr-1" />
                            ) : (
                              <WifiOff className="w-3 h-3 mr-1" />
                            )}
                            {device.status}
                          </span>
                        </td>
                        {/* Battery and Signal cells removed */}
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2 text-[#9499b7] text-sm">
                            <Clock className="w-4 h-4" />
                            {device.lastReport}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2 text-[#9499b7] text-sm">
                            <MapPin className="w-4 h-4" />
                            {device.location}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => toast.info("View device details")}
                              className="p-2 rounded-lg neu-raised text-[#9499b7] hover:text-[#cc0000] transition-all"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => toast.info("Device settings")}
                              className="p-2 rounded-lg neu-raised text-[#9499b7] hover:text-amber-500 transition-all"
                            >
                              <Settings className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </AnimatedList>
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Pagination */}
        <div className="flex justify-between items-center text-sm">
          <span className="text-[#9499b7]">
            Showing {filteredDevices.length} of {devices.length} devices
          </span>
          <div className="flex gap-2">
            <button className="px-3 py-2 rounded-lg neu-btn text-[#9499b7] transition-all">
              Previous
            </button>
            <button className="px-3 py-2 rounded-lg neu-pressed neu-accent-blue text-[#FFFDF7]">
              1
            </button>
            <button className="px-3 py-2 rounded-lg neu-btn text-[#9499b7] transition-all">
              2
            </button>
            <button className="px-3 py-2 rounded-lg neu-btn text-[#9499b7] transition-all">
              Next
            </button>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
