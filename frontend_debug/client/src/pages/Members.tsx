/**
 * Members Page - Modern Futuristic Design
 * Design: Dark theme with glassmorphism cards, neon accents
 * Features: Organization members management
 */

import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import Layout from "@/components/Layout";
import {
  Mail,
  Search,
  Check,
  Users,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { AnimatedList } from "@/components/ui/animated-list";
import { OceanWave } from "@/components/ui/ocean-wave";
import * as api from "@/lib/api";

type MemberCard = {
  id: string; // email
  email: string;
  name: string;
  status: "Active" | "Inactive";
  joinedAt: string;
  tanksCount: number;
  tankLabels: string[];
};

function nameFromEmail(email: string): string {
  const local = (email || '').split('@')[0] || '';
  const cleaned = local.replace(/[._-]+/g, ' ').trim();
  if (!cleaned) return email;
  return cleaned
    .split(' ')
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export default function Members() {
  const [, setLocation] = useLocation();
  const { isAuthenticated, isViewer } = useAuth();
  const [members, setMembers] = useState<MemberCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    if (!isAuthenticated) {
      setLocation("/");
    }
  }, [isAuthenticated, setLocation]);

  useEffect(() => {
    const loadRecipients = async () => {
      setLoading(true);
      try {
        const [devices, recipients, settings] = await Promise.all([
          api.getDevices(),
          api.listAlarmNotificationRecipients(),
          api.getUserSettings().catch(() => null),
        ]);

        const gatewayNames = settings?.gateway_names || {};
        const sensorNames = settings?.sensor_names || {};

        const deviceById = new Map<number, api.Device>();
        devices.forEach(d => deviceById.set(d.id, d));

        // email -> member aggregation
        const byEmail = new Map<string, {
          email: string;
          name?: string;
          isActive: boolean;
          createdAt?: string;
          tankLabels: Set<string>;
        }>();

        recipients.forEach(r => {
          const email = (r.email || '').trim().toLowerCase();
          if (!email) return;

          const existing = byEmail.get(email) || {
            email,
            name: r.name,
            isActive: false,
            createdAt: r.created_at,
            tankLabels: new Set<string>(),
          };

          existing.isActive = existing.isActive || !!r.is_active;
          if (!existing.name && r.name) existing.name = r.name;
          if (r.created_at && (!existing.createdAt || new Date(r.created_at) < new Date(existing.createdAt))) {
            existing.createdAt = r.created_at;
          }

          const device = deviceById.get(r.device);
          const gatewayId = device?.gateway_id;
          if (gatewayId) {
            const gwName = (gatewayNames[gatewayId] || '').trim() || (device?.name || '').trim() || gatewayId;
            // If we can infer a tank name (by device + channel), use it; otherwise just show gateway
            // Note: recipients are device-level, so we show tank group name here.
            existing.tankLabels.add(gwName);

            // If there are explicit tank names for this gateway, surface up to 3 of them for clarity.
            const tankKeys = Object.keys(sensorNames).filter(k => k.startsWith(`${gatewayId}_`));
            for (const k of tankKeys.slice(0, 3)) {
              const tankName = (sensorNames[k] || '').trim();
              if (tankName) existing.tankLabels.add(`${gwName} / ${tankName}`);
            }
          }

          byEmail.set(email, existing);
        });

        const rows: MemberCard[] = Array.from(byEmail.values())
          .map(v => {
            const joined = v.createdAt ? new Date(v.createdAt).toLocaleDateString() : '—';
            const tankLabels = Array.from(v.tankLabels);
            tankLabels.sort((a, b) => a.localeCompare(b));
            return {
              id: v.email,
              email: v.email,
              name: (v.name || '').trim() || nameFromEmail(v.email),
              status: (v.isActive ? 'Active' : 'Inactive') as 'Active' | 'Inactive',
              joinedAt: joined,
              tanksCount: tankLabels.length,
              tankLabels,
            };
          })
          // Only show active recipients as "members" (per request)
          .filter(m => m.status === 'Active')
          .sort((a, b) => a.email.localeCompare(b.email));

        setMembers(rows);
      } catch (e) {
        console.error(e);
        toast.error('Failed to load email alert members');
      } finally {
        setLoading(false);
      }
    };

    if (isAuthenticated) {
      loadRecipients();
    }
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    return null;
  }

  const filteredMembers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return members;
    return members.filter(m => m.name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q));
  }, [members, searchTerm]);

  const uniqueTankGroups = useMemo(() => {
    const set = new Set<string>();
    members.forEach(m => {
      m.tankLabels.forEach(t => set.add(t));
    });
    return set.size;
  }, [members]);

  return (
    <Layout title="Members">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
              <div className="w-14 h-14 rounded-xl neu-raised bg-gradient-to-br from-[#3d4468] to-[#6c7293] flex items-center justify-center flex-shrink-0">
              <Users className="w-7 h-7 text-[#FFFDF7]" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl font-bold text-[#3d4468] truncate">Members</h1>
              <p className="text-[#6c7293] truncate">Manage your organization members</p>
            </div>
          </div>
          {!isViewer && (
            <button
              onClick={() => setLocation('/alarm-notification-recipients')}
              className="flex items-center gap-2 px-5 py-3 rounded-xl neu-btn neu-accent-blue text-[#FFFDF7] font-medium transition-all flex-shrink-0"
            >
              <Mail className="w-5 h-5" />
              Manage Email Recipients
            </button>
          )}
        </div>

        {/* Stats */}
        <AnimatedList className="grid grid-cols-1 md:grid-cols-3 gap-4" delay={200}>
          <div className="bg-gradient-to-br from-[#8B5CF6] to-[#7C3AED] rounded-2xl p-5 relative overflow-hidden group hover:scale-[1.02] transition-transform ">
            <Users className="w-16 h-16 text-[#9499b7]/70/10 absolute -right-2 -top-2 rotate-12 pointer-events-none" />
            <OceanWave variant="light" />
            <div className="relative z-10">
              <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/30 flex items-center justify-center backdrop-blur-sm flex-shrink-0">
                  <Users className="w-5 h-5 text-[#FFFDF7]" />
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full flex-shrink-0 bg-emerald-500/30 text-[#FFFDF7]">
                  {loading ? '…' : members.length}
                </span>
              </div>
              <p className="text-3xl font-bold text-[#FFFDF7] mb-1 truncate">{loading ? '—' : members.length}</p>
              <p className="text-[#FFFDF7]/80 text-sm font-medium truncate">Email Alert Members</p>
            </div>
          </div>
          <div className="bg-gradient-to-br from-[#F59E0B] to-[#EA580C] rounded-2xl p-5 relative overflow-hidden group hover:scale-[1.02] transition-transform ">
            <Mail className="w-16 h-16 text-[#FFFDF7]/10 absolute -right-2 -top-2 rotate-12 pointer-events-none" />
            <OceanWave variant="light" />
            <div className="relative z-10">
              <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/30 flex items-center justify-center backdrop-blur-sm flex-shrink-0">
                  <Mail className="w-5 h-5 text-[#FFFDF7]" />
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full flex-shrink-0 bg-emerald-500/30 text-[#FFFDF7]">
                  {loading ? '…' : uniqueTankGroups}
                </span>
              </div>
              <p className="text-3xl font-bold text-[#FFFDF7] mb-1 truncate">
                {loading ? '—' : uniqueTankGroups}
              </p>
              <p className="text-[#FFFDF7]/80 text-sm font-medium truncate">Assigned Tanks/Groups</p>
            </div>
          </div>
          <div className="bg-gradient-to-br from-[#10B981] to-[#059669] rounded-2xl p-5 relative overflow-hidden group hover:scale-[1.02] transition-transform ">
            <Check className="w-16 h-16 text-[#FFFDF7]/10 absolute -right-2 -top-2 rotate-12 pointer-events-none" />
            <OceanWave variant="light" />
            <div className="relative z-10">
              <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/30 flex items-center justify-center backdrop-blur-sm flex-shrink-0">
                  <Check className="w-5 h-5 text-[#FFFDF7]" />
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full flex-shrink-0 bg-emerald-500/30 text-[#FFFDF7]">
                  {loading ? '…' : members.length}
                </span>
              </div>
              <p className="text-3xl font-bold text-[#FFFDF7] mb-1 truncate">
                {loading ? '—' : members.length}
              </p>
              <p className="text-[#FFFDF7]/80 text-sm font-medium truncate">Active Recipients</p>
            </div>
          </div>
        </AnimatedList>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#9499b7]" />
          <input
            type="text"
            placeholder="Search email alert members..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-4 py-3 rounded-xl neu-input text-[#3d4468] placeholder-[#9499b7] transition-all outline-none"
          />
        </div>

        {/* Members Table */}
        {loading ? (
          <div className="p-10 rounded-2xl neu-card flex items-center justify-center gap-2 text-[#3d4468]">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Loading email recipients…</span>
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="p-10 rounded-2xl neu-card text-center">
            <p className="text-[#3d4468] font-semibold">No email alert members found</p>
            <p className="text-[#6c7293] text-sm mt-1">Add recipients in Alarm Notification Recipients.</p>
          </div>
        ) : (
          <div className="rounded-2xl neu-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b bg-[#e0e5ec]/50">
                    <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-[#6c7293]">Member</th>
                    <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-[#6c7293]">Assigned Tanks/Groups</th>
                    <th className="px-6 py-4 text-center text-xs font-semibold uppercase tracking-wider text-[#6c7293]">Count</th>
                    <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-[#6c7293]">Added</th>
                    <th className="px-6 py-4 text-center text-xs font-semibold uppercase tracking-wider text-[#6c7293]">Status</th>
                  </tr>
                </thead>
                <tbody>
                  <AnimatedList delay={150} asFragment>
                    {filteredMembers.map((m) => (
                      <tr key={m.id} className="border-b hover:bg-[#e0e5ec]/50 transition-colors">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full neu-raised flex items-center justify-center text-[#6c7293] font-semibold text-sm flex-shrink-0">
                              {m.name.charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-[#3d4468] truncate">{m.name}</p>
                              <p className="text-sm text-[#9499b7] truncate">{m.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          {m.tankLabels.length === 0 ? (
                            <span className="text-sm text-[#9499b7]">—</span>
                          ) : (
                            <div className="flex flex-wrap gap-2 min-w-[220px]">
                              {m.tankLabels.slice(0, 3).map((t) => (
                                <span key={t} className="px-2.5 py-1 rounded-lg neu-badge text-[#6c7293] text-xs font-medium">
                                  {t}
                                </span>
                              ))}
                              {m.tankLabels.length > 3 && (
                                <span className="px-2.5 py-1 rounded-lg neu-badge text-[#9499b7] text-xs font-medium">
                                  +{m.tankLabels.length - 3} more
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-6 py-4 text-center">
                          <span className="inline-flex items-center justify-center w-10 h-10 rounded-lg neu-raised text-[#3d4468] font-semibold text-sm">
                            {m.tanksCount}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <span className="text-sm text-[#6c7293] whitespace-nowrap">{m.joinedAt}</span>
                        </td>
                        <td className="px-6 py-4 text-center">
                          <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full neu-badge text-[#6c7293] text-xs font-semibold">
                            <Check className="w-4 h-4" />
                            Active
                          </span>
                        </td>
                      </tr>
                    ))}
                  </AnimatedList>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
