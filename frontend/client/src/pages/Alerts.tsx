/**
 * Alerts — layout aligned with masvingoproposal.space-z.ai
 */

import { useState } from "react";
import Layout from "@/components/Layout";
import { useAlertsData } from "@/hooks/useApi";
import {
  Loader2,
  Bell,
  AlertTriangle,
  Info,
  CheckCircle,
  Clock,
} from "lucide-react";
import { toast } from "sonner";

const SEVERITY_STYLES = {
  critical: {
    border: "border-l-[#cc0000]",
    badge: "bg-[#cc0000]/10 text-[#cc0000]",
    label: "Critical",
    icon: AlertTriangle,
  },
  warning: {
    border: "border-l-amber-500",
    badge: "bg-amber-500/10 text-amber-700",
    label: "Warning",
    icon: Bell,
  },
  info: {
    border: "border-l-[#6c7293]",
    badge: "bg-[#3d4468]/10 text-[#3d4468]",
    label: "Info",
    icon: Info,
  },
} as const;

export default function Alerts() {
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "resolved">("all");
  const [severityFilter, setSeverityFilter] = useState<"all" | "critical" | "warning" | "info">("all");
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const { alerts, stats, loading, resolve } = useAlertsData(
    statusFilter === "all" ? undefined : statusFilter,
    severityFilter === "all" ? undefined : severityFilter
  );

  const handleResolve = async (id: string) => {
    setResolvingId(id);
    try {
      await resolve(id);
      toast.success("Alert resolved");
    } catch {
      toast.error("Failed to resolve alert");
    } finally {
      setResolvingId(null);
    }
  };

  return (
    <Layout title="Alerts" breadcrumb="Active warnings and issues">
      <div className="space-y-6">
        {/* 3 stat cards: Active, Critical, Warnings */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {loading ? (
            [1, 2, 3].map((i) => (
              <div key={i} className="neu-card p-4 animate-pulse"><div className="h-16 bg-[#edf0f4] rounded" /></div>
            ))
          ) : (
            <>
              <div className="neu-card p-4 flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl neu-pressed flex items-center justify-center flex-shrink-0">
                  <Bell className="h-6 w-6 text-amber-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-[#3d4468]">{stats.active}</p>
                  <p className="text-xs text-[#9499b7] font-bold uppercase tracking-wider">Active Alerts</p>
                </div>
              </div>
              <div className="neu-card p-4 flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl neu-pressed flex items-center justify-center flex-shrink-0">
                  <AlertTriangle className="h-6 w-6 text-[#cc0000]" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-[#3d4468]">{stats.critical}</p>
                  <p className="text-xs text-[#9499b7] font-bold uppercase tracking-wider">Critical</p>
                </div>
              </div>
              <div className="neu-card p-4 flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl neu-pressed flex items-center justify-center flex-shrink-0">
                  <Bell className="h-6 w-6 text-amber-500" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-[#3d4468]">{stats.warning}</p>
                  <p className="text-xs text-[#9499b7] font-bold uppercase tracking-wider">Warnings</p>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="w-[150px] px-3 py-2 rounded-xl neu-raised text-sm text-[#3d4468] outline-none"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="resolved">Resolved</option>
          </select>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as typeof severityFilter)}
            className="w-[150px] px-3 py-2 rounded-xl neu-raised text-sm text-[#3d4468] outline-none"
          >
            <option value="all">All Severity</option>
            <option value="critical">Critical</option>
            <option value="warning">Warning</option>
            <option value="info">Info</option>
          </select>
        </div>

        {/* Alert list */}
        <div className="space-y-3">
          {loading ? (
            [1, 2, 3, 4].map((i) => (
              <div key={i} className="neu-card p-4 animate-pulse"><div className="h-20 bg-[#edf0f4] rounded" /></div>
            ))
          ) : alerts.length === 0 ? (
            <div className="neu-card p-8 text-center">
              <CheckCircle className="h-10 w-10 text-emerald-500 mx-auto mb-2" />
              <p className="text-[#9499b7]">No alerts found</p>
            </div>
          ) : (
            alerts.map((alert) => {
              const sev = SEVERITY_STYLES[alert.severity] ?? SEVERITY_STYLES.info;
              const Icon = sev.icon;
              return (
                <div key={alert.id} className={`neu-card border-l-4 ${sev.border} overflow-hidden`}>
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <Icon className="h-5 w-5 mt-0.5 shrink-0 text-[#6c7293]" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-[#3d4468]">{alert.title}</span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${sev.badge}`}>{sev.label}</span>
                          </div>
                          <p className="text-sm text-[#6c7293] mt-1">{alert.message}</p>
                          <div className="flex items-center gap-3 mt-2 text-xs text-[#9499b7]">
                            <span className="font-medium text-[#3d4468]">{alert.tank.name}</span>
                            <span className="flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {formatAlertTime(alert.createdAt)}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0">
                        {alert.status === "resolved" ? (
                          <span className="text-xs text-emerald-600 font-medium flex items-center gap-1">
                            <CheckCircle className="h-4 w-4" /> Resolved
                          </span>
                        ) : (
                          <button
                            onClick={() => handleResolve(alert.id)}
                            disabled={resolvingId === alert.id}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold neu-raised text-[#6c7293] hover:text-[#3d4468] disabled:opacity-50"
                          >
                            {resolvingId === alert.id ? "Resolving..." : "Resolve"}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </Layout>
  );
}

function formatAlertTime(iso: string): string {
  try {
    const d = new Date(iso);
    const diff = Date.now() - d.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    if (days === 0) return "today";
    if (days === 1) return "1 day ago";
    if (days < 7) return `${days} days ago`;
    if (days < 30) return `${Math.floor(days / 7)} weeks ago`;
    return d.toLocaleDateString();
  } catch {
    return iso;
  }
}
