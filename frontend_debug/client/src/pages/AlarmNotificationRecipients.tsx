/**
 * AlarmNotificationRecipients Page - Light Sky Blue Theme
 * Features: External collaborator notifications
 */

import { useEffect, useMemo, useState } from "react";
import { useLocation, Link } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import Layout from "@/components/Layout";
import {
  UserPlus,
  Plus,
  Trash2,
  ChevronDown,
  ChevronRight,
  Gauge,
  Info,
  Bell,
} from "lucide-react";
import { toast } from "sonner";
import { AnimatedList } from "@/components/ui/animated-list";
import { useDevices } from "@/hooks/useApi";
import {
  addAlarmNotificationRecipient,
  deleteAlarmNotificationRecipient,
  getUserSettings,
  listAlarmNotificationRecipients,
  type AlarmNotificationRecipient,
} from "@/lib/api";

type GatewayGroup = {
  id: string;
  name: string;
  devices: Array<{ id: number; name: string; location: string; gatewayId: string }>;
};

export default function AlarmNotificationRecipients() {
  const [, setLocation] = useLocation();
  const { isAuthenticated, isViewer } = useAuth();
  const { devices, loading: devicesLoading, error: devicesError } = useDevices();
  const [expandedProjects, setExpandedProjects] = useState<string[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<number | null>(null);
  const [recipients, setRecipients] = useState<AlarmNotificationRecipient[]>([]);
  const [recipientsLoading, setRecipientsLoading] = useState(false);
  const [newRecipient, setNewRecipient] = useState({ email: "", name: "" });
  const [saving, setSaving] = useState(false);
  const [gatewayNames, setGatewayNames] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isAuthenticated) {
      setLocation("/");
    }
  }, [isAuthenticated, setLocation]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    (async () => {
      try {
        const settings = await getUserSettings();
        if (!cancelled) {
          setGatewayNames(settings?.gateway_names || {});
        }
      } catch {
        // non-fatal: fall back to IDs/device names
        if (!cancelled) setGatewayNames({});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  const projectsWithDevices: GatewayGroup[] = useMemo(() => {
    const byGateway = new Map<string, GatewayGroup>();

    // Exclude LoRaWAN virtual gateways — this frontend is for Modbus radar devices only
    for (const d of devices.filter(d => !d.gateway_id.startsWith('LORAWAN_'))) {
      const gatewayId = d.gateway_id;
      const displayName = (gatewayNames?.[gatewayId] || d.name || gatewayId).trim() || gatewayId;
      const groupId = gatewayId;

      if (!byGateway.has(groupId)) {
        byGateway.set(groupId, {
          id: groupId,
          name: displayName,
          devices: [],
        });
      }

      const location = (d.location || "Unassigned").trim() || "Unassigned";
      byGateway.get(groupId)!.devices.push({
        id: d.id,
        name: d.name,
        location,
        gatewayId,
      });
    }

    return Array.from(byGateway.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [devices, gatewayNames]);

  useEffect(() => {
    // Expand first group by default when devices load
    if (expandedProjects.length === 0 && projectsWithDevices.length > 0) {
      setExpandedProjects([projectsWithDevices[0].id]);
    }
  }, [expandedProjects.length, projectsWithDevices]);

  useEffect(() => {
    if (!isAuthenticated) return;
    if (!devicesLoading && devicesError) {
      toast.error("Failed to load devices");
    }
  }, [isAuthenticated, devicesLoading, devicesError]);

  async function loadRecipients(deviceId: number) {
    setRecipientsLoading(true);
    try {
      const list = await listAlarmNotificationRecipients(deviceId);
      setRecipients(list);
    } catch (e: any) {
      setRecipients([]);
      toast.error(e?.message ?? "Failed to load recipients");
    } finally {
      setRecipientsLoading(false);
    }
  }

  useEffect(() => {
    if (!isAuthenticated) return;
    if (selectedDeviceId == null) {
      setRecipients([]);
      return;
    }
    loadRecipients(selectedDeviceId);
  }, [isAuthenticated, selectedDeviceId]);

  if (!isAuthenticated) {
    return null;
  }

  const toggleProject = (projectId: string) => {
    setExpandedProjects((prev) =>
      prev.includes(projectId) ? prev.filter((p) => p !== projectId) : [...prev, projectId]
    );
  };

  const handleAddRecipient = async () => {
    if (selectedDeviceId == null) {
      toast.error("Select a device first");
      return;
    }
    if (!newRecipient.email) {
      toast.error("Please fill in email");
      return;
    }

    setSaving(true);
    try {
      await addAlarmNotificationRecipient({
        device: selectedDeviceId,
        email: newRecipient.email,
        name: newRecipient.name || undefined,
        is_active: true,
      });
      setNewRecipient({ email: "", name: "" });
      await loadRecipients(selectedDeviceId);
      toast.success("Recipient added");
    } catch (e: any) {
      toast.error(e?.data?.detail || e?.message || "Failed to add recipient");
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveRecipient = async (recipientId: number) => {
    if (selectedDeviceId == null) return;
    setSaving(true);
    try {
      await deleteAlarmNotificationRecipient(recipientId);
      await loadRecipients(selectedDeviceId);
      toast.success("Recipient removed");
    } catch (e: any) {
      toast.error(e?.data?.detail || e?.message || "Failed to remove recipient");
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveAll = async () => {
    if (selectedDeviceId == null) return;
    if (recipients.length === 0) return;
    setSaving(true);
    try {
      await Promise.all(recipients.map((r) => deleteAlarmNotificationRecipient(r.id)));
      await loadRecipients(selectedDeviceId);
      toast.success("All recipients removed");
    } catch (e: any) {
      toast.error(e?.data?.detail || e?.message || "Failed to remove all recipients");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Layout title="Alarm Notification Recipients">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-xl neu-raised bg-gradient-to-br from-[#cc0000] to-[#9d0000] flex items-center justify-center flex-shrink-0">
              <Bell className="w-7 h-7 text-[#FFFDF7]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-[#3d4468]">Alarm Notification Recipients</h1>
              <p className="text-[#9499b7]">Manage who receives alarm notifications</p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 p-1.5 rounded-xl bg-[#edf0f4]/80 w-fit">
          <Link href="/levelsensor-settings">
            <button className="px-4 py-2.5 rounded-lg text-[#6c7293] hover:text-[#3d4468] hover:bg-white/60 transition-all font-medium">
              RadarSensor Settings
            </button>
          </Link>
          <Link href="/alarm-notification-recipients">
            <button className="px-4 py-2.5 rounded-lg neu-pressed text-[#3d4468] font-medium">
              Alarm Notification Recipients
            </button>
          </Link>
        </div>

        {/* Info Banner */}
        <div className="p-4 rounded-xl neu-flat flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#edf0f4] flex items-center justify-center flex-shrink-0">
            <Info className="w-4 h-4 text-[#6c7293]" />
          </div>
          <p className="text-[#6c7293] text-sm leading-relaxed">
            Project managers and members will always receive the alarm notification emails. This
            setup is for external collaborators.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Left Column - Gateway List */}
          <div className="neu-card p-6 rounded-2xl">
            <h2 className="text-lg font-semibold text-[#3d4468] mb-4">District List</h2>
            <div className="space-y-2 max-h-96 overflow-y-auto custom-scrollbar">
              <AnimatedList delay={200}>
                {devicesLoading ? (
                  <p className="text-sm text-[#9499b7] p-3">Loading devices...</p>
                ) : projectsWithDevices.length === 0 ? (
                  <p className="text-sm text-[#9499b7]/70 p-3">No devices found</p>
                ) : (
                  projectsWithDevices.map((project) => (
                    <div key={project.id}>
                      <button
                        onClick={() => toggleProject(project.id)}
                        className="neu-flat w-full flex items-center gap-2 p-3 hover:bg-[#e0e5ec]/50 rounded-xl text-left transition-all"
                      >
                        {expandedProjects.includes(project.id) ? (
                          <ChevronDown className="w-4 h-4 text-[#9499b7]" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-[#9499b7]" />
                        )}
                        <span className="font-medium text-[#3d4468]">{project.name}</span>
                      </button>
                      {expandedProjects.includes(project.id) && (
                        <div className="ml-6 space-y-1">
                          {project.devices.length > 0 ? (
                            project.devices.map((device) => (
                              <button
                                key={device.id}
                                onClick={() => setSelectedDeviceId(device.id)}
                                className={`w-full flex items-center gap-2 p-3 rounded-xl text-left transition-all ${
                                  selectedDeviceId === device.id
                                    ? "neu-pressed"
                                    : "neu-flat hover:bg-[#e0e5ec]/50"
                                }`}
                              >
                                <Gauge
                                  className={`w-4 h-4 ${
                                    selectedDeviceId === device.id ? "text-[#cc0000]" : "text-[#9499b7]/70"
                                  }`}
                                />
                                <div>
                                  <p
                                    className={`text-sm ${
                                      selectedDeviceId === device.id ? "text-[#cc0000]" : "text-[#3d4468]"
                                    }`}
                                  >
                                    {gatewayNames?.[device.gatewayId] || device.name || device.gatewayId}
                                  </p>
                                  <p className="text-xs text-[#9499b7]">District ID: {device.gatewayId}</p>
                                </div>
                              </button>
                            ))
                          ) : (
                            <p className="text-sm text-[#9499b7]/70 p-3">No devices linked</p>
                          )}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </AnimatedList>
            </div>
          </div>

          {/* Right Column - Recipient Form */}
          <div className="neu-card p-6 rounded-2xl">
            <h2 className="text-lg font-semibold text-[#3d4468] mb-4 flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-[#cc0000]" />
              Notification Recipients
            </h2>

            <div className="space-y-4">
              {!isViewer && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-[#6c7293] mb-2">
                      <span className="text-[#cc0000]">*</span> Email Address
                    </label>
                    <input
                      type="email"
                      value={newRecipient.email}
                      onChange={(e) => setNewRecipient({ ...newRecipient, email: e.target.value })}
                      placeholder="Enter email address"
                      className="neu-input w-full px-4 py-3 rounded-xl text-[#3d4468] placeholder-gray-400 focus:ring-2 focus:ring-[#3d4468]/20 transition-all outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#6c7293] mb-2">
                      Display Name (optional)
                    </label>
                    <input
                      type="text"
                      value={newRecipient.name}
                      onChange={(e) => setNewRecipient({ ...newRecipient, name: e.target.value })}
                      placeholder="Enter display name"
                      className="neu-input w-full px-4 py-3 rounded-xl text-[#3d4468] placeholder-gray-400 focus:ring-2 focus:ring-[#3d4468]/20 transition-all outline-none"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-sm font-medium text-[#6c7293] mb-2">Recipient(s)</label>
                <div className="neu-pressed rounded-xl min-h-24 p-3">
                  {recipientsLoading ? (
                    <p className="text-sm text-[#9499b7] text-center py-4">Loading recipients...</p>
                  ) : recipients.length > 0 ? (
                    <div className="space-y-2">
                      <AnimatedList delay={200}>
                      {recipients.map((recipient) => (
                        <div
                          key={recipient.id}
                          className="neu-flat flex items-center justify-between p-3 rounded-lg"
                        >
                          <div>
                            <p className="text-sm font-medium text-[#3d4468]">{recipient.name || "(No name)"}</p>
                            <p className="text-xs text-[#9499b7]">{recipient.email}</p>
                          </div>
                          {!isViewer && (
                            <button
                              onClick={() => handleRemoveRecipient(recipient.id)}
                              disabled={saving}
                              className="neu-raised p-2 rounded-lg text-[#cc0000] hover:bg-[#cc0000]/10 transition-all"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ))}
                      </AnimatedList>
                    </div>
                  ) : (
                    <p className="text-sm text-[#9499b7]/70 text-center py-4">No Recipient Added</p>
                  )}
                </div>
              </div>

              {!isViewer && (
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={handleAddRecipient}
                    disabled={saving || selectedDeviceId == null}
                    className="neu-btn neu-accent-blue flex items-center gap-2 px-4 py-2 rounded-xl text-[#FFFDF7] font-medium transition-all"
                  >
                    <Plus className="w-4 h-4" />
                    {saving ? "Saving..." : "Add"}
                  </button>
                  <button
                    onClick={() => {
                      if (recipients.length > 0) {
                        void handleRemoveRecipient(recipients[recipients.length - 1].id);
                      }
                    }}
                    disabled={saving || recipients.length === 0}
                    className="neu-btn px-4 py-2 rounded-xl text-[#6c7293] transition-all"
                  >
                    Remove
                  </button>
                  <button
                    onClick={handleRemoveAll}
                    disabled={saving || recipients.length === 0}
                    className="neu-btn px-4 py-2 rounded-xl text-[#6c7293] transition-all"
                  >
                    Remove All
                  </button>
                  <button
                    onClick={() => toast.success("Changes are saved automatically")}
                    className="neu-btn neu-accent-teal px-4 py-2 rounded-xl text-[#FFFDF7] font-medium transition-all"
                  >
                    Save Changes
                  </button>
                </div>
              )}

              <button
                onClick={() => setLocation("/levelsensor-settings")}
                className="neu-btn w-full px-4 py-3 rounded-xl text-[#6c7293] transition-all"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
