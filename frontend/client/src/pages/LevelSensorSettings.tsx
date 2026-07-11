/**
 * LevelSensorSettings Page - Light Sky Blue Theme
 * Features: Device configuration and settings with real API data
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, Link } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { getToken, API_BASE_URL, getUserSettings, saveUserSettings, syncTankSettings } from "@/lib/api";
import Layout from "@/components/Layout";
import {
  Gauge,
  ChevronDown,
  ChevronRight,
  Settings,
  Save,
  Loader2,
  Wifi,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";
import { AnimatedList } from "@/components/ui/animated-list";

interface TankSettings {
  tankHeight: number;
  tankRadius: number;
  invertLevelAlarm: number;
  fullSupplyAlarm: number;
  alarmReminderIntervalSeconds?: number;
}

type AllSensorSettings = Record<string, TankSettings>;

const DEFAULT_TANK_SETTINGS: TankSettings = {
  tankHeight: 10.0,
  tankRadius: 2.5,
  invertLevelAlarm: 1.0,
  fullSupplyAlarm: 9.0,
  alarmReminderIntervalSeconds: 3600,
};

const SENSOR_SETTINGS_KEY = 'hydrocloud_sensor_settings';
const SENSOR_NAMES_KEY = 'hydrocloud_sensor_names';

// Cross-page sync events (same tab). Cross-tab is handled via the `storage` event.
const SENSOR_SETTINGS_UPDATED_EVENT = 'hydrocloud-settings-updated';
const SENSOR_NAMES_UPDATED_EVENT = 'hydrocloud-sensor-names-updated';

type CustomNames = Record<string, string>;

function intervalToSeconds(value: number, unit: 'min' | 'hr'): number {
  const v = Number.isFinite(value) ? value : 0;
  if (unit === 'min') return Math.max(0, Math.round(v * 60));
  return Math.max(0, Math.round(v * 3600));
}

function secondsToUnit(seconds: number): { value: number; unit: 'min' | 'hr' } {
  const s = Number.isFinite(seconds) ? Math.max(0, Math.round(seconds)) : 0;
  if (s > 0 && s % 3600 === 0) return { value: s / 3600, unit: 'hr' };
  if (s > 0 && s % 60 === 0) return { value: s / 60, unit: 'min' };
  // fallback: show minutes
  return { value: s / 60, unit: 'min' };
}

function getSettingsKey(gatewayId: string, aiId: string): string {
  return `${gatewayId}_${aiId}`;
}

function loadSensorSettings(): AllSensorSettings {
  try {
    const stored = localStorage.getItem(SENSOR_SETTINGS_KEY);
    return stored ? JSON.parse(stored) : {};
  } catch {
    return {};
  }
}

function saveSensorSettings(settings: AllSensorSettings): void {
  localStorage.setItem(SENSOR_SETTINGS_KEY, JSON.stringify(settings));
}

function loadSensorNames(): CustomNames {
  try {
    const stored = localStorage.getItem(SENSOR_NAMES_KEY);
    return stored ? JSON.parse(stored) : {};
  } catch {
    return {};
  }
}

function saveSensorNames(names: CustomNames): void {
  localStorage.setItem(SENSOR_NAMES_KEY, JSON.stringify(names));
}

export default function LevelSensorSettings() {
  const [, setLocation] = useLocation();
  const { isAuthenticated, isViewer, user, isLoading: authLoading } = useAuth();
  const isReadonly = isViewer || user?.email === 'water@masvingocctelemetry.org';
  const [expandedGateways, setExpandedGateways] = useState<string[]>([]);

  // Toggle expanded state for a section
  const toggleSection = (sectionId: string) => {
    setExpandedGateways(prev => 
      prev.includes(sectionId) 
        ? prev.filter(id => id !== sectionId)
        : [...prev, sectionId]
    );
  };

  // Fetch connected gateways from API
  const [gateways, setGateways] = useState<any[]>([]);
  const [gatewaysLoading, setGatewaysLoading] = useState(true);

  // Per-sensor settings (persisted: localStorage + DB)
  const [sensorSettings, setSensorSettings] = useState<AllSensorSettings>(() => loadSensorSettings());
  const [sensorNames, setSensorNames] = useState<CustomNames>(() => loadSensorNames());
  const [settingsLoading, setSettingsLoading] = useState(false);
  const syncTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Load connected gateways from API
  useEffect(() => {
    const loadGateways = async () => {
      try {
        setGatewaysLoading(true);
        const token = getToken();
        const response = await fetch(`${API_BASE_URL}/api/gateways/`, {
          headers: token ? { 'Authorization': `Token ${token}` } : {},
        });
        
        if (response.ok) {
          const data = await response.json();
          // Exclude LoRaWAN virtual gateways — this frontend is for Modbus radar devices only
          const filtered = data.filter((gw: any) => !gw.gateway_id.startsWith('LORAWAN_'));
          console.log('[RadarSensor Settings] Loaded gateways:', filtered);
          setGateways(filtered);
        } else {
          console.error('[RadarSensor Settings] Failed to load gateways:', response.status);
        }
      } catch (error) {
        console.error('[RadarSensor Settings] Error loading gateways:', error);
      } finally {
        setGatewaysLoading(false);
      }
    };
    
    if (isAuthenticated) {
      loadGateways();
    }
  }, [isAuthenticated]);

  // Load sensor settings from backend on mount (so they survive restarts and sync across devices)
  useEffect(() => {
    const loadFromBackend = async () => {
      try {
        setSettingsLoading(true);
        const backendSettings = await getUserSettings();
        if (backendSettings.sensor_names && Object.keys(backendSettings.sensor_names).length > 0) {
          setSensorNames(backendSettings.sensor_names);
          saveSensorNames(backendSettings.sensor_names);
          window.dispatchEvent(new CustomEvent(SENSOR_NAMES_UPDATED_EVENT, { detail: backendSettings.sensor_names }));
        }
        if (backendSettings.sensor_settings && Object.keys(backendSettings.sensor_settings).length > 0) {
          setSensorSettings(backendSettings.sensor_settings);
          saveSensorSettings(backendSettings.sensor_settings);
          window.dispatchEvent(new CustomEvent(SENSOR_SETTINGS_UPDATED_EVENT, { detail: backendSettings.sensor_settings }));
        }
      } catch (error) {
        console.error('[LevelSensorSettings] Failed to load backend settings:', error);
      } finally {
        setSettingsLoading(false);
      }
    };

    if (!authLoading && isAuthenticated) {
      loadFromBackend();
    }
  }, [authLoading, isAuthenticated]);

  const syncToBackend = useCallback((nextSettings: AllSensorSettings) => {
    if (syncTimerRef.current) {
      clearTimeout(syncTimerRef.current);
    }

    // Debounce to avoid hammering the API while typing
    syncTimerRef.current = setTimeout(async () => {
      try {
        await saveUserSettings({ sensor_settings: nextSettings });
        await syncTankSettings(nextSettings);
      } catch (error) {
        console.error('[LevelSensorSettings] Backend sync failed:', error);
      }
    }, 800);
  }, []);

  const updateSensorName = useCallback((gatewayId: string, aiId: string, name: string) => {
    const key = `${gatewayId}_${aiId}`;
    const next = { ...sensorNames, [key]: name };
    setSensorNames(next);
    saveSensorNames(next);
    window.dispatchEvent(new CustomEvent(SENSOR_NAMES_UPDATED_EVENT, { detail: next }));

    // Debounced backend save for names (same timer as settings to avoid extra chatter)
    if (syncTimerRef.current) {
      clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = setTimeout(async () => {
      try {
        await saveUserSettings({ sensor_names: next });
      } catch (error) {
        console.error('[LevelSensorSettings] Failed to save sensor names to backend:', error);
      }
    }, 800);
  }, [sensorNames]);

  const updateSensorSetting = useCallback((gatewayId: string, aiId: string, field: keyof TankSettings, value: number) => {
    const key = getSettingsKey(gatewayId, aiId);
    setSensorSettings(prev => {
      const current = prev[key] || DEFAULT_TANK_SETTINGS;
      const next: AllSensorSettings = {
        ...prev,
        [key]: {
          ...current,
          [field]: value,
        },
      };
      saveSensorSettings(next);
      window.dispatchEvent(new CustomEvent(SENSOR_SETTINGS_UPDATED_EVENT, { detail: next }));
      syncToBackend(next);
      return next;
    });
  }, [syncToBackend]);

  // Keep this page in sync when other pages update names/settings
  useEffect(() => {
    const handleSensorSettingsUpdate = (event: CustomEvent<AllSensorSettings>) => {
      setSensorSettings(event.detail);
      saveSensorSettings(event.detail);
    };
    const handleSensorNamesUpdate = (event: CustomEvent<CustomNames>) => {
      setSensorNames(event.detail);
      saveSensorNames(event.detail);
    };
    const handleStorage = (event: StorageEvent) => {
      try {
        if (event.key === SENSOR_SETTINGS_KEY && event.newValue) {
          setSensorSettings(JSON.parse(event.newValue) as AllSensorSettings);
          return;
        }
        if (event.key === SENSOR_NAMES_KEY && event.newValue) {
          setSensorNames(JSON.parse(event.newValue) as CustomNames);
          return;
        }
      } catch {
        // ignore malformed data
      }
    };

    window.addEventListener(SENSOR_SETTINGS_UPDATED_EVENT, handleSensorSettingsUpdate as EventListener);
    window.addEventListener(SENSOR_NAMES_UPDATED_EVENT, handleSensorNamesUpdate as EventListener);
    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener(SENSOR_SETTINGS_UPDATED_EVENT, handleSensorSettingsUpdate as EventListener);
      window.removeEventListener(SENSOR_NAMES_UPDATED_EVENT, handleSensorNamesUpdate as EventListener);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      setLocation("/");
    }
  }, [isAuthenticated, authLoading, setLocation]);

  if (authLoading || !isAuthenticated) {
    return null;
  }

  const getStatusBadge = (isOnline: boolean) => {
    if (isOnline) {
      return (
        <span className="flex items-center gap-1.5 px-3 py-1 rounded-lg neu-badge text-[#6c7293] text-sm">
          <Wifi className="w-4 h-4" />
          Online
        </span>
      );
    }
    return (
      <span className="flex items-center gap-1.5 px-3 py-1 rounded-lg neu-badge bg-[#edf0f4] text-[#6c7293] text-sm">
        <WifiOff className="w-4 h-4" />
        Offline
      </span>
    );
  };

  // Always show all radars - no device selection needed
  return (
    <Layout title="RadarSensor Settings">
      <div className="space-y-6">
        <AnimatedList className="space-y-6" delay={200}>
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-xl neu-raised bg-gradient-to-br from-[#3d4468] to-[#6c7293] flex items-center justify-center flex-shrink-0">
                  <Settings className="w-7 h-7 text-[#FFFDF7]" />
                </div>
                <div className="min-w-0">
                  <h1 className="text-2xl font-bold text-[#3d4468]">RadarSensor Settings</h1>
                  <p className="text-[#9499b7]">Configure your RadarSensor devices</p>
                </div>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex flex-wrap gap-2 p-1.5 rounded-xl bg-[#edf0f4]/80 w-fit">
              <Link href="/levelsensor-settings">
                <button className="px-4 py-2.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 text-[#FFFDF7] font-medium ">
                  RadarSensor Settings
                </button>
              </Link>
              <Link href="/alarm-notification-recipients">
                <button className="px-4 py-2.5 rounded-lg text-[#6c7293] hover:text-[#3d4468] hover:bg-white/60 transition-all font-medium">
                  Alarm Notification Recipients
                </button>
              </Link>
            </div>

            {gatewaysLoading || settingsLoading ? (
              <div className="p-8 rounded-2xl neu-card text-center">
                <Loader2 className="w-12 h-12 mx-auto mb-4 text-amber-500 animate-spin" />
                <h2 className="text-xl font-semibold text-[#3d4468] mb-2">Detecting Radar Devices...</h2>
                <p className="text-[#6c7293]">Loading districts and saved settings</p>
              </div>
            ) : gateways.length === 0 ? (
              <div className="p-8 rounded-2xl neu-card text-center">
                <div className="w-20 h-20 mx-auto mb-4 rounded-2xl bg-[#edf0f4] flex items-center justify-center-inner">
                  <WifiOff className="w-10 h-10 text-[#9499b7]/70" />
                </div>
                <h2 className="text-xl font-semibold text-[#3d4468] mb-2">No Radar Devices Found</h2>
                <p className="text-[#6c7293] mb-4">
                  No Modbus districts are currently connected
                </p>
                <button 
                  onClick={() => window.location.reload()}
                  className="px-6 py-3 rounded-xl neu-btn text-[#3d4468] font-medium transition-all hover:scale-105"
                >
                  Refresh
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                {gateways.map((gateway, index) => {
                  const isOnline = gateway.is_online;
                  const lastSeenDate = gateway.last_seen ? new Date(gateway.last_seen) : null;
                  const now = new Date();
                  const secondsSinceLastSeen = lastSeenDate ? (now.getTime() - lastSeenDate.getTime()) / 1000 : Infinity;
                  const recentlyOnline = secondsSinceLastSeen <= 3600; // 1 hour timeout
                  const isExpanded = expandedGateways.includes(gateway.gateway_id);
                  
                  return (
                    <div key={gateway.gateway_id} className="rounded-2xl neu-card overflow-hidden">
                      {/* District Header */}
                      <button
                        type="button"
                        onClick={() => toggleSection(gateway.gateway_id)}
                        className="w-full p-6 flex items-center justify-between hover:bg-[#e0e5ec]/50 transition-all"
                      >
                        <div className="flex items-center gap-4">
                          <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${
                            recentlyOnline ? 'bg-gradient-to-br from-[#3d4468] to-[#6c7293]' : 'bg-[#bec3cf]'
                          }`}>
                            <Gauge className="w-6 h-6 text-[#FFFDF7]" />
                          </div>
                          <div className="text-left">
                            <h3 className="text-lg font-semibold text-[#3d4468]">
                              District {index + 1}
                            </h3>
                            <p className="text-xs text-[#9499b7] font-mono">{gateway.gateway_id}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          {recentlyOnline ? (
                            <span className="flex items-center gap-1.5 px-3 py-1 rounded-lg neu-badge text-[#6c7293] text-xs font-medium">
                              <Wifi className="w-3 h-3" />
                              Online
                            </span>
                          ) : (
                            <span className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#edf0f4] text-[#6c7293] text-xs font-medium">
                              <WifiOff className="w-3 h-3" />
                              Offline
                            </span>
                          )}
                          {isExpanded ? (
                            <ChevronDown className="w-5 h-5 text-[#9499b7]" />
                          ) : (
                            <ChevronRight className="w-5 h-5 text-[#9499b7]" />
                          )}
                        </div>
                      </button>

                      {/* District Settings - Expanded */}
                      {isExpanded && (
                        <div className="px-6 pb-6 space-y-4">
                          <div className="grid md:grid-cols-2 gap-4 mt-4">
                            <div className="space-y-1">
                              <label className="text-sm font-medium text-[#6c7293]">Messages Received</label>
                              <div className="px-4 py-3 rounded-xl neu-input text-[#3d4468] font-semibold">
                                {gateway.message_count.toLocaleString()}
                              </div>
                            </div>
                            <div className="space-y-1">
                              <label className="text-sm font-medium text-[#6c7293]">Last Seen</label>
                              <div className="px-4 py-3 rounded-xl neu-input text-[#3d4468] font-medium">
                                {lastSeenDate ? lastSeenDate.toLocaleString() : 'Never'}
                              </div>
                            </div>
                          </div>

                          {/* Tank Configuration for AI channels */}
                          <div className="space-y-3">
                            <h4 className="text-sm font-semibold text-[#3d4468] flex items-center gap-2">
                              <Settings className="w-4 h-4" />
                              Sensor Channels Configuration
                            </h4>
                            <div className="grid md:grid-cols-3 gap-4">
                              {[
                                { label: 'AI1', aiId: 'ai1' },
                                { label: 'AI2', aiId: 'ai2' },
                                { label: 'AI3', aiId: 'ai3' },
                              ].map(({ label, aiId }) => {
                                const key = getSettingsKey(gateway.gateway_id, aiId);
                                const s = sensorSettings[key] || DEFAULT_TANK_SETTINGS;
                                const nameKey = `${gateway.gateway_id}_${aiId}`;
                                const displayName = sensorNames[nameKey] || label;
                                const interval = secondsToUnit(s.alarmReminderIntervalSeconds ?? 3600);

                                return (
                                  <div key={key} className="p-4 rounded-xl neu-flat">
                                    <h5 className="text-sm font-semibold text-[#3d4468] mb-3">{displayName}</h5>
                                    <div className="space-y-2">
                                      <div>
                                        <label className="text-xs text-[#6c7293]">Tank Name</label>
                                        <input
                                          type="text"
                                          value={displayName}
                                          readOnly={isReadonly}
                                          onChange={isReadonly ? undefined : (e) => updateSensorName(gateway.gateway_id, aiId, e.target.value)}
                                          className={`w-full mt-1 px-3 py-2 rounded-lg neu-input text-sm${isReadonly ? ' opacity-70 cursor-default' : ''}`}
                                          placeholder="e.g. Tank 1"
                                        />
                                      </div>
                                      <div>
                                        <label className="text-xs text-[#6c7293]">Tank Height</label>
                                        <input
                                          type="number"
                                          step="0.1"
                                          value={s.tankHeight}
                                          readOnly={isReadonly}
                                          onChange={isReadonly ? undefined : (e) => updateSensorSetting(gateway.gateway_id, aiId, 'tankHeight', parseFloat(e.target.value || '0'))}
                                          className={`w-full mt-1 px-3 py-2 rounded-lg neu-input text-sm${isReadonly ? ' opacity-70 cursor-default' : ''}`}
                                          placeholder="meters"
                                        />
                                      </div>
                                      <div>
                                        <label className="text-xs text-[#6c7293]">Tank Radius</label>
                                        <input
                                          type="number"
                                          step="0.1"
                                          value={s.tankRadius}
                                          readOnly={isReadonly}
                                          onChange={isReadonly ? undefined : (e) => updateSensorSetting(gateway.gateway_id, aiId, 'tankRadius', parseFloat(e.target.value || '0'))}
                                          className={`w-full mt-1 px-3 py-2 rounded-lg neu-input text-sm${isReadonly ? ' opacity-70 cursor-default' : ''}`}
                                          placeholder="meters"
                                        />
                                      </div>
                                      <div>
                                        <label className="text-xs text-rose-700">Low Alarm</label>
                                        <input
                                          type="number"
                                          step="0.1"
                                          value={s.invertLevelAlarm}
                                          readOnly={isReadonly}
                                          onChange={isReadonly ? undefined : (e) => updateSensorSetting(gateway.gateway_id, aiId, 'invertLevelAlarm', parseFloat(e.target.value || '0'))}
                                          className={`w-full mt-1 px-3 py-2 rounded-lg neu-input text-sm${isReadonly ? ' opacity-70 cursor-default' : ''}`}
                                          placeholder="meters"
                                        />
                                      </div>
                                      <div>
                                        <label className="text-xs text-amber-700">High Alarm</label>
                                        <input
                                          type="number"
                                          step="0.1"
                                          value={s.fullSupplyAlarm}
                                          readOnly={isReadonly}
                                          onChange={isReadonly ? undefined : (e) => updateSensorSetting(gateway.gateway_id, aiId, 'fullSupplyAlarm', parseFloat(e.target.value || '0'))}
                                          className={`w-full mt-1 px-3 py-2 rounded-lg neu-input text-sm${isReadonly ? ' opacity-70 cursor-default' : ''}`}
                                          placeholder="meters"
                                        />
                                      </div>

                                      <div>
                                        <label className="text-xs text-indigo-700">Critical Email Interval</label>
                                        <div className="mt-1 grid grid-cols-3 gap-2">
                                          <input
                                            type="number"
                                            min={1}
                                            step={1}
                                            value={Number.isFinite(interval.value) ? interval.value : 1}
                                            readOnly={isReadonly}
                                            onChange={isReadonly ? undefined : (e) => {
                                              const nextValue = Math.max(1, parseInt(e.target.value || '1', 10));
                                              const seconds = intervalToSeconds(nextValue, interval.unit);
                                              updateSensorSetting(gateway.gateway_id, aiId, 'alarmReminderIntervalSeconds', seconds);
                                            }}
                                            className={`col-span-2 w-full px-3 py-2 rounded-lg neu-input text-sm${isReadonly ? ' opacity-70 cursor-default' : ''}`}
                                            placeholder="1"
                                          />
                                          <select
                                            value={interval.unit}
                                            disabled={isReadonly}
                                            onChange={isReadonly ? undefined : (e) => {
                                              const unit = (e.target.value === 'hr' ? 'hr' : 'min') as 'min' | 'hr';
                                              const seconds = intervalToSeconds(interval.value || 1, unit);
                                              updateSensorSetting(gateway.gateway_id, aiId, 'alarmReminderIntervalSeconds', seconds);
                                            }}
                                            className={`w-full px-3 py-2 rounded-lg neu-input text-sm${isReadonly ? ' opacity-70 cursor-default' : ''}`}
                                          >
                                            <option value="min">mins</option>
                                            <option value="hr">hrs</option>
                                          </select>
                                        </div>
                                        <p className="text-[11px] text-indigo-700/80 mt-1">
                                          Repeat CRITICAL email only after this interval if level stays LOW/HIGH.
                                        </p>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {/* Save Button — hidden for viewer/readonly accounts */}
                          {!isReadonly && (
                            <div className="flex justify-end pt-2">
                              <button
                                onClick={async () => {
                                  try {
                                    await saveUserSettings({ sensor_settings: sensorSettings, sensor_names: sensorNames });
                                    await syncTankSettings(sensorSettings);
                                    toast.success(`Settings saved for District ${index + 1}`);
                                  } catch (error) {
                                    toast.error('Failed to save settings');
                                  }
                                }}
                                className="px-6 py-2.5 rounded-xl neu-btn text-[#3d4468] font-medium transition-all flex items-center gap-2"
                              >
                                <Save className="w-4 h-4" />
                                Save Settings
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </AnimatedList>
        </div>
      </Layout>
    );
}
