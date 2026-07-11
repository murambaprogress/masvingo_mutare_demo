/**
 * AdminAlarms Page - Modern Futuristic Design
 * Design: Dark theme with glassmorphism cards, neon accents
 * Features: Alarm management across all users
 */

import AdminLayout from "@/components/AdminLayout";
import { useMemo, useState } from "react";
import { Search, AlertTriangle, CheckCircle, CloudRain, Eye, Clock, Bell, BellOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AnimatedList } from "@/components/ui/animated-list";
import { OceanWave } from "@/components/ui/ocean-wave";
import { useAlarmEvents, useDevices } from "@/hooks/useApi";

export default function AdminAlarms() {
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState<"all" | "triggered" | "acknowledged">("all");
  const { events, loading, acknowledge } = useAlarmEvents();
  const { devices } = useDevices();

  const deviceMap = useMemo(() => {
    const map = new Map<number, (typeof devices)[number]>();
    devices.forEach((d) => map.set(d.id, d));
    return map;
  }, [devices]);

  const alarms = useMemo(() => {
    return events.map((event) => {
      const device = deviceMap.get(event.device);
      const isAcknowledged = event.acknowledged;
      const typeLabel = event.event_type === 'gateway_offline'
        ? 'Gateway Offline'
        : event.event_type === 'invert_level'
          ? 'Low Level Alarm'
          : 'High Level Alarm';

      return {
        id: event.id,
        device: event.gateway_id || `Device ${event.device}`,
        deviceName: device?.name || `Device ${event.device}`,
        project: "Masvingo City Council",
        owner: "Masvingo City Council",
        type: typeLabel,
        status: isAcknowledged ? "acknowledged" : "triggered",
        triggeredAt: new Date(event.triggered_at).toLocaleString(),
      };
    });
  }, [events, deviceMap]);

  const filteredAlarms = alarms.filter((alarm) => {
    const matchesSearch =
      alarm.device.toLowerCase().includes(searchTerm.toLowerCase()) ||
      alarm.deviceName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      alarm.project.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = filterStatus === "all" || alarm.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  const statusCounts = {
    all: alarms.length,
    triggered: alarms.filter((a) => a.status === "triggered").length,
    acknowledged: alarms.filter((a) => a.status === "acknowledged").length,
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "triggered":
        return (
          <span className="flex items-center gap-1.5 px-2 py-1 rounded-lg neu-badge text-[#cc0000] text-xs font-medium">
            <AlertTriangle className="w-3 h-3" />
            Triggered
          </span>
        );
      case "acknowledged":
        return (
          <span className="flex items-center gap-1.5 px-2 py-1 rounded-lg neu-badge text-[#6c7293] text-xs font-medium">
            <CheckCircle className="w-3 h-3" />
            Acknowledged
          </span>
        );
    }
  };

  const handleAcknowledge = async (alarmId: number) => {
    try {
      await acknowledge(alarmId);
      toast.success("Alarm acknowledged");
    } catch {
      toast.error("Failed to acknowledge alarm");
    }
  };

  return (
    <AdminLayout title="Alarm Management">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
              <div className="w-14 h-14 rounded-xl neu-raised bg-gradient-to-br from-[#cc0000] to-[#9d0000] flex items-center justify-center flex-shrink-0">
              <Bell className="w-7 h-7 text-[#FFFDF7]" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl font-bold text-[#3d4468] truncate">Alarm Management</h1>
              <p className="text-[#6c7293] truncate">Monitor all system alarms</p>
            </div>
          </div>
        </div>

        {/* Stats */}
        <AnimatedList className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-fade-in-up" delay={200}>
          <div className="bg-gradient-to-br from-[#3d4468] to-[#6c7293] rounded-2xl p-5 relative overflow-hidden group hover:scale-[1.02] transition-transform  animate-fade-in-up" style={{ animationDelay: '0ms' }}>
            <Bell className="w-16 h-16 text-[#9499b7]/70/10 absolute -right-2 -top-2 rotate-12 pointer-events-none" />
            <OceanWave variant="light" />
            <div className="relative z-10">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center backdrop-blur-sm flex-shrink-0">
                  <Bell className="w-5 h-5 text-[#FFFDF7]" />
                </div>
              </div>
              <p className="text-3xl font-bold text-[#FFFDF7] mb-1 truncate">{loading ? "..." : statusCounts.all}</p>
              <p className="text-[#FFFDF7]/80 text-sm font-medium truncate">Total Alarms</p>
            </div>
          </div>
          <div className="bg-gradient-to-br from-[#EF4444] to-[#DC2626] rounded-2xl p-5 relative overflow-hidden group hover:scale-[1.02] transition-transform  animate-fade-in-up" style={{ animationDelay: '100ms' }}>
            <AlertTriangle className="w-16 h-16 text-[#9499b7]/70/10 absolute -right-2 -top-2 rotate-12 pointer-events-none" />
            <OceanWave variant="light" />
            <div className="relative z-10">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center backdrop-blur-sm flex-shrink-0">
                  <AlertTriangle className="w-5 h-5 text-[#FFFDF7]" />
                </div>
              </div>
              <p className="text-3xl font-bold text-[#FFFDF7] mb-1 truncate">{loading ? "..." : statusCounts.triggered}</p>
              <p className="text-[#FFFDF7]/80 text-sm font-medium truncate">Triggered</p>
            </div>
          </div>
          <div className="bg-gradient-to-br from-[#10B981] to-[#059669] rounded-2xl p-5 relative overflow-hidden group hover:scale-[1.02] transition-transform  animate-fade-in-up" style={{ animationDelay: '200ms' }}>
            <CloudRain className="w-16 h-16 text-[#9499b7]/70/10 absolute -right-2 -top-2 rotate-12 pointer-events-none" />
            <OceanWave variant="light" />
            <div className="relative z-10">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center backdrop-blur-sm flex-shrink-0">
                  <CheckCircle className="w-5 h-5 text-[#FFFDF7]" />
                </div>
              </div>
              <p className="text-3xl font-bold text-[#FFFDF7] mb-1 truncate">{loading ? "..." : statusCounts.acknowledged}</p>
              <p className="text-[#FFFDF7]/80 text-sm font-medium truncate">Acknowledged</p>
            </div>
          </div>
        </AnimatedList>

        {/* Search & Filters */}
        <div className="flex flex-col md:flex-row gap-4">
          <div className="flex-1 relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#9499b7]/70" />
            <input
              type="text"
              placeholder="Search alarms by device, name, or project..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-12 pr-4 py-3 rounded-xl neu-input text-[#3d4468] placeholder-gray-400 transition-all outline-none"
            />
          </div>
          <div className="flex gap-2">
            <AnimatedList className="flex gap-2" delay={200}>
            {(["all", "triggered", "acknowledged"] as const).map((status) => (
              <button
                key={status}
                onClick={() => setFilterStatus(status)}
                className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${filterStatus === status
                    ? "neu-pressed neu-accent-blue text-[#FFFDF7]"
                    : "neu-btn text-[#9499b7] hover:bg-[#edf0f4]"
                  }`}
              >
                {status.charAt(0).toUpperCase() + status.slice(1)} ({statusCounts[status]})
              </button>
            ))}
            </AnimatedList>
          </div>
        </div>

        {/* Alarms Table */}
        <div className="rounded-2xl neu-card overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="w-8 h-8 animate-spin text-[#cc0000]" />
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
                    Type
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                    Triggered At
                  </th>
                  <th className="px-6 py-4 text-right text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="">
                <AnimatedList delay={200} asFragment>
                {filteredAlarms.map((alarm) => (
                  <tr key={alarm.id} className="hover:bg-[#e0e5ec]/50 transition-all">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 neu-raised`}
                        >
                          <Bell
                            className={`w-5 h-5 ${alarm.status === "triggered"
                                ? "text-[#cc0000]"
                                : "text-[#6c7293]"
                              }`}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[#3d4468] font-medium truncate">{alarm.deviceName}</p>
                          <p className="text-[#9499b7] text-sm truncate">{alarm.device}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-[#6c7293] truncate">{alarm.project}</p>
                      <p className="text-[#9499b7]/70 text-sm truncate">{alarm.owner}</p>
                    </td>
                    <td className="px-6 py-4">
                      <span className="px-2 py-1 rounded-lg neu-badge bg-[#edf0f4] text-[#6c7293] text-sm">
                        {alarm.type}
                      </span>
                    </td>
                    <td className="px-6 py-4">{getStatusBadge(alarm.status)}</td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 text-[#9499b7] text-sm">
                        <Clock className="w-4 h-4" />
                        {alarm.triggeredAt}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => toast.info("View alarm details")}
                          className="p-2 rounded-lg neu-raised text-[#9499b7]/70 hover:text-cyan-600 transition-all"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {alarm.status !== "acknowledged" && (
                          <button
                            onClick={() => handleAcknowledge(alarm.id)}
                            className="p-2 rounded-lg neu-raised text-[#9499b7]/70 hover:text-emerald-600 transition-all"
                          >
                            <BellOff className="w-4 h-4" />
                          </button>
                        )}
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
      </div>
    </AdminLayout>
  );
}
