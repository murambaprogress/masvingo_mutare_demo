/**
 * Live Feed & Radar Monitor Page
 * Combines real-time sensor feed and radar monitor into one tabbed view
 */

import { useEffect, useState, useRef } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import Layout from "@/components/Layout";
import { OceanWave } from "@/components/ui/ocean-wave";
import {
  Activity,
  Wifi,
  WifiOff,
  RefreshCw,
  Gauge,
  Thermometer,
  Droplets,
  Clock,
  TrendingUp,
  TrendingDown,
  Minus,
  Radio,
  Pencil,
  Check,
  X,
} from "lucide-react";
import { getToken, API_BASE_URL, WS_BASE_URL, getUserSettings, saveUserSettings } from "@/lib/api";
import { formatLastSeenText, isGatewayOnlineFromLastSeen } from "@/lib/lastSeen";

const MASVINGO_GATEWAY_IDS = new Set([
  '9YA123F0TFZ69A7T',
  'AZ805X1845U5C7DL',
]);

function formatMasvingoLastSeenText(lastSeen?: string | null, now: Date = new Date()): string {
  if (!lastSeen) return "Never";
  const d = new Date(lastSeen);
  if (Number.isNaN(d.getTime())) return "Never";

  const seconds = (now.getTime() - d.getTime()) / 1000;
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} hours ago`;
  return d.toLocaleString();
}

interface GatewayReading {
  gateway_id: string;
  ai1: number | null;
  ai2: number | null;
  ai3: number | null;
  timestamp: string;
  trend: {
    ai1: 'up' | 'down' | 'stable';
    ai2: 'up' | 'down' | 'stable';
    ai3: 'up' | 'down' | 'stable';
  };
}

interface WebSocketMessage {
  type: string;
  gateway_id: string;
  data: {
    AI1?: number;
    AI2?: number;
    AI3?: number;
    timestamp?: string;
  };
}

interface GatewayStatus {
  gateway_id: string;
  is_online: boolean;
  last_seen: string;
  message_count: number;
}

// Gateway configuration loaded from API
interface GatewayConfig {
  id: string;
  defaultName: string;
  tankCount: number;
  color: string;
}

// Custom names storage keys
const GATEWAY_NAMES_KEY = 'hydrocloud_gateway_names';
const SENSOR_NAMES_KEY = 'hydrocloud_sensor_names';

// Cross-page sync events (same tab). Cross-tab is handled via the `storage` event.
const SENSOR_SETTINGS_UPDATED_EVENT = 'hydrocloud-settings-updated';
const SENSOR_NAMES_UPDATED_EVENT = 'hydrocloud-sensor-names-updated';
const GATEWAY_NAMES_UPDATED_EVENT = 'hydrocloud-gateway-names-updated';

type CustomNames = Record<string, string>;

// Load custom names from localStorage
function loadGatewayNames(): CustomNames {
  try {
    const stored = localStorage.getItem(GATEWAY_NAMES_KEY);
    return stored ? JSON.parse(stored) : {};
  } catch { return {}; }
}

function loadSensorNames(): CustomNames {
  try {
    const stored = localStorage.getItem(SENSOR_NAMES_KEY);
    return stored ? JSON.parse(stored) : {};
  } catch { return {}; }
}

function saveGatewayNames(names: CustomNames): void {
  localStorage.setItem(GATEWAY_NAMES_KEY, JSON.stringify(names));
}

function saveSensorNames(names: CustomNames): void {
  localStorage.setItem(SENSOR_NAMES_KEY, JSON.stringify(names));
}

// Get sensor name (custom or default)
function getSensorName(gatewayId: string, sensorId: string): string {
  const customNames = loadSensorNames();
  const key = `${gatewayId}_${sensorId}`;
  if (customNames[key]) return customNames[key];
  const defaults: Record<string, string> = { ai1: 'Tank 1', ai2: 'Tank 2', ai3: 'Tank 3' };
  return defaults[sensorId] || sensorId.toUpperCase();
}

// Sensor settings interface (synced from RadarMonitor)
interface TankSettings {
  tankHeight: number; // E - also serves as max distance (span) at 4mA
  tankRadius: number;
  invertLevelAlarm: number; // low level alarm  (25% = 2.5m)
  almostFullAlarm?: number; // optional for backward compatibility with saved settings
  fullSupplyAlarm: number;  // overflow alarm    (80% = 8.0m)
  alarmReminderIntervalSeconds?: number; // optional, used by other pages/settings payloads
}

type AllSensorSettings = Record<string, TankSettings>;

const DEFAULT_TANK_SETTINGS: TankSettings = {
  tankHeight: 10.0,
  tankRadius: 2.5,
  invertLevelAlarm: 2.5, // Low alert at 25%  (2.5m of 10m)
  almostFullAlarm: 7.5,  // Almost-full at 75% (7.5m of 10m)
  fullSupplyAlarm: 8.0,  // Overflow at 80%    (8.0m of 10m)
};

const SENSOR_SETTINGS_KEY = 'hydrocloud_sensor_settings';

// Helper function to generate settings key
function getSettingsKey(gatewayId: string, aiId: string): string {
  return `${gatewayId}_${aiId}`;
}

// Helper function to get sensor-specific settings with fallback to defaults
function getSensorSettings(gatewayId: string, aiId: string, allSettings: AllSensorSettings): TankSettings {
  const key = getSettingsKey(gatewayId, aiId);
  return allSettings[key] || DEFAULT_TANK_SETTINGS;
}

function loadSensorSettingsFromStorage(): AllSensorSettings {
  try {
    const stored = localStorage.getItem(SENSOR_SETTINGS_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch { }
  return {};
}

// Convert 4-20mA signal to distance D using distance mode formula:
// Distance = (mA - 4) × tankHeight / 16
// Returns null if sensor is offline (mA is null, undefined, or 0)
function mAToDistanceWithSettings(mA: number | null, tankHeight: number): number | null {
  // Treat null, undefined, or 0 as sensor offline
  if (mA === null || mA === undefined || mA === 0) return null;
  // Values below 4mA indicate sensor error/offline
  if (mA < 4) return null;
  const clampedMA = Math.min(20, mA);
  const distance = ((clampedMA - 4) / 16) * tankHeight;
  return Math.round(distance * 100) / 100;
}

// Calculate actual water level: Level = E - D
// Returns null if sensor is offline
function calculateWaterLevelWithSettings(mA: number | null, settings: TankSettings): number | null {
  const distance = mAToDistanceWithSettings(mA, settings.tankHeight);
  if (distance === null) return null;
  const level = settings.tankHeight - distance;
  return Math.max(0, Math.round(level * 100) / 100);
}

export default function LiveFeed() {
  const [, setLocation] = useLocation();
  const { isAuthenticated, isViewer, isLoading: authLoading } = useAuth();
  const [readings, setReadings] = useState<Record<string, GatewayReading>>({});
  const [gatewayStatus, setGatewayStatus] = useState<Record<string, GatewayStatus>>({});
  const [wsConnected, setWsConnected] = useState(false);

  // Dynamic gateways loaded from API (same as RadarMonitor)
  const [gateways, setGateways] = useState<GatewayConfig[]>([]);
  const [gatewaysLoading, setGatewaysLoading] = useState(true);

  // Load gateways from API on mount (same logic as RadarMonitor)
  useEffect(() => {
    const loadGateways = async () => {
      try {
        setGatewaysLoading(true);
        const token = getToken();
        const response = await fetch(`${API_BASE_URL}/api/gateways/`, {
          headers: token ? { 'Authorization': `Token ${token}` } : {},
        });

        if (response.ok) {
          const rawData: GatewayStatus[] = await response.json();
          // Exclude LoRaWAN virtual gateways — they use gateway_id like LORAWAN_XXXX
          const data = rawData.filter(gw => !gw.gateway_id.startsWith('LORAWAN_'));
          console.log('[LiveFeed] Loaded gateways from API:', data);

          // Known gateway tank counts — 9YA123F0TFZ69A7T has 3 tanks (AI1/2/3),
          // AZ805X1845U5C7DL has 2 tanks (AI1/2).
          const KNOWN_TANK_COUNTS: Record<string, number> = {
            '9YA123F0TFZ69A7T': 3,
            'AZ805X1845U5C7DL': 2,
          };

          const KNOWN_GATEWAY_NAMES: Record<string, string> = {
            '9YA123F0TFZ69A7T': 'Mucheke District',
            'AZ805X1845U5C7DL': 'Rujeko District',
          };

          // Convert API response to GatewayConfig format
          const colors = ['blue', 'emerald', 'violet', 'amber', 'rose', 'cyan'];
          const gatewayConfigs: GatewayConfig[] = data.map((gw, index) => ({
            id: gw.gateway_id,
            defaultName: KNOWN_GATEWAY_NAMES[gw.gateway_id] ?? `District ${index + 1}`,
            tankCount: KNOWN_TANK_COUNTS[gw.gateway_id] ?? 3,
            color: colors[index % colors.length],
          }));

          setGateways(gatewayConfigs);
        } else {
          console.error('[LiveFeed] Failed to load gateways:', response.status);
        }
      } catch (error) {
        console.error('[LiveFeed] Error loading gateways:', error);
      } finally {
        setGatewaysLoading(false);
      }
    };

    loadGateways();
  }, []);

  // Load sensor settings (synced from RadarMonitor)
  const [sensorSettings, setSensorSettings] = useState<AllSensorSettings>(() => loadSensorSettingsFromStorage());

  // Names state (so UI updates immediately when names change)
  const [gatewayNames, setGatewayNames] = useState<CustomNames>(() => loadGatewayNames());

  // Sensor name editing
  const [sensorNames, setSensorNames] = useState<CustomNames>(() => loadSensorNames());
  const [editingSensor, setEditingSensor] = useState<string | null>(null); // key: gatewayId_sensorId
  const [tempSensorName, setTempSensorName] = useState('');

  // Debounce backend sync for names/settings
  const backendSyncTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Listen for settings + name updates from other pages (RadarMonitor / LevelSensorSettings)
  useEffect(() => {
    const handleSettingsUpdate = (event: CustomEvent<AllSensorSettings>) => {
      setSensorSettings(event.detail);
    };

    const handleSensorNamesUpdate = (event: CustomEvent<CustomNames>) => {
      setSensorNames(event.detail);
      saveSensorNames(event.detail);
    };

    const handleGatewayNamesUpdate = (event: CustomEvent<CustomNames>) => {
      setGatewayNames(event.detail);
      saveGatewayNames(event.detail);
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
        if (event.key === GATEWAY_NAMES_KEY && event.newValue) {
          setGatewayNames(JSON.parse(event.newValue) as CustomNames);
          return;
        }
      } catch {
        // ignore malformed data
      }
    };

    window.addEventListener(SENSOR_SETTINGS_UPDATED_EVENT, handleSettingsUpdate as EventListener);
    window.addEventListener(SENSOR_NAMES_UPDATED_EVENT, handleSensorNamesUpdate as EventListener);
    window.addEventListener(GATEWAY_NAMES_UPDATED_EVENT, handleGatewayNamesUpdate as EventListener);
    window.addEventListener('storage', handleStorage);

    // Also poll localStorage for changes (in case of page refresh)
    const interval = setInterval(() => {
      const newSettings = loadSensorSettingsFromStorage();
      setSensorSettings(newSettings);
    }, 5000);

    return () => {
      window.removeEventListener(SENSOR_SETTINGS_UPDATED_EVENT, handleSettingsUpdate as EventListener);
      window.removeEventListener(SENSOR_NAMES_UPDATED_EVENT, handleSensorNamesUpdate as EventListener);
      window.removeEventListener(GATEWAY_NAMES_UPDATED_EVENT, handleGatewayNamesUpdate as EventListener);
      window.removeEventListener('storage', handleStorage);
      clearInterval(interval);
    };
  }, []);

  // Format meters value (shows water level using current settings)
  // sensorId should be in format "gatewayId_ai1"
  const formatMetersWithSensor = (mA: number | null, gatewayId: string, aiId: string): string => {
    const settings = getSensorSettings(gatewayId, aiId, sensorSettings);
    const level = calculateWaterLevelWithSettings(mA, settings);
    if (level === null) return '--';
    return level.toFixed(2);
  };
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const prevReadingsRef = useRef<Record<string, GatewayReading>>({});

  // Load saved settings/names from backend so they survive restarts.
  // For viewer accounts the backend proxies the main account's names, so polling
  // ensures the viewer sees updates the main account makes without refreshing.
  useEffect(() => {
    const loadFromBackend = async () => {
      try {
        const backendSettings = await getUserSettings();

        if (backendSettings.gateway_names && Object.keys(backendSettings.gateway_names).length > 0) {
          setGatewayNames(backendSettings.gateway_names);
          saveGatewayNames(backendSettings.gateway_names);
          window.dispatchEvent(new CustomEvent(GATEWAY_NAMES_UPDATED_EVENT, { detail: backendSettings.gateway_names }));
        }
        if (backendSettings.sensor_names && Object.keys(backendSettings.sensor_names).length > 0) {
          setSensorNames(backendSettings.sensor_names);
          saveSensorNames(backendSettings.sensor_names);
          window.dispatchEvent(new CustomEvent(SENSOR_NAMES_UPDATED_EVENT, { detail: backendSettings.sensor_names }));
        }
        if (backendSettings.sensor_settings && Object.keys(backendSettings.sensor_settings).length > 0) {
          setSensorSettings(backendSettings.sensor_settings);
          localStorage.setItem(SENSOR_SETTINGS_KEY, JSON.stringify(backendSettings.sensor_settings));
          window.dispatchEvent(new CustomEvent(SENSOR_SETTINGS_UPDATED_EVENT, { detail: backendSettings.sensor_settings }));
        }
      } catch (error) {
        console.error('[LiveFeed] Failed to load backend settings:', error);
      }
    };

    if (!isAuthenticated) return;
    loadFromBackend();
    // Poll every 30 s so viewer sees name changes from the main account live.
    const poll = setInterval(loadFromBackend, 30_000);
    return () => clearInterval(poll);
  }, [isAuthenticated]);

  // Get sensor name with live state
  const getSensorNameLive = (gatewayId: string, sensorId: string): string => {
    const key = `${gatewayId}_${sensorId}`;
    if (sensorNames[key]) return sensorNames[key];
    const defaults: Record<string, string> = { ai1: 'Tank 1', ai2: 'Tank 2', ai3: 'Tank 3' };
    return defaults[sensorId] || sensorId.toUpperCase();
  };

  const startEditingSensor = (gatewayId: string, sensorId: string) => {
    const key = `${gatewayId}_${sensorId}`;
    setEditingSensor(key);
    setTempSensorName(getSensorNameLive(gatewayId, sensorId));
  };

  const saveSensorName = () => {
    if (editingSensor && tempSensorName.trim()) {
      const newNames = { ...sensorNames, [editingSensor]: tempSensorName.trim() };
      setSensorNames(newNames);
      saveSensorNames(newNames);
      window.dispatchEvent(new CustomEvent(SENSOR_NAMES_UPDATED_EVENT, { detail: newNames }));

      // Debounced sync to DB (user_settings.sensor_names)
      if (backendSyncTimerRef.current) {
        clearTimeout(backendSyncTimerRef.current);
      }
      backendSyncTimerRef.current = setTimeout(async () => {
        try {
          await saveUserSettings({ sensor_names: newNames });
        } catch (error) {
          console.error('[LiveFeed] Failed to save sensor names to backend:', error);
        }
      }, 800);
    }
    setEditingSensor(null);
    setTempSensorName('');
  };

  const cancelEditingSensor = () => {
    setEditingSensor(null);
    setTempSensorName('');
  };

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      setLocation("/");
      return;
    }

    // Wait for gateways to be loaded
    if (gatewaysLoading || gateways.length === 0) {
      return;
    }

    // Fetch initial readings for all gateways
    const fetchInitialReadings = async () => {
      const token = getToken();
      for (const gateway of gateways) {
        try {
          const res = await fetch(`${API_BASE_URL}/api/readings/latest?gateway_id=${gateway.id}`, {
            headers: token ? { Authorization: `Token ${token}` } : {},
          });
          if (res.ok) {
            const data = await res.json();
            setReadings(prev => ({
              ...prev,
              [gateway.id]: {
                gateway_id: gateway.id,
                ai1: data.AI1,
                ai2: data.AI2,
                ai3: data.AI3,
                timestamp: data.timestamp,
                trend: { ai1: 'stable', ai2: 'stable', ai3: 'stable' },
              },
            }));
          }
        } catch (error) {
          console.error(`Error fetching initial reading for ${gateway.id}:`, error);
        }
      }
    };

    // Fetch gateway status from MQTT listener
    const fetchGatewayStatus = async () => {
      const token = getToken();
      try {
        const res = await fetch(`${API_BASE_URL}/api/gateways/`, {
          headers: token ? { Authorization: `Token ${token}` } : {},
        });
        if (res.ok) {
          const data: GatewayStatus[] = await res.json();
          const statusMap: Record<string, GatewayStatus> = {};
          data.forEach(s => { statusMap[s.gateway_id] = s; });
          setGatewayStatus(statusMap);
        }
      } catch (error) {
        console.error('Error fetching gateway status:', error);
      }
    };

    fetchInitialReadings();
    fetchGatewayStatus();

    // Connect to WebSocket for real-time updates
    const wsUrl = `${WS_BASE_URL}/ws/readings/`;

    let isActive = true;
    let reconnectTimeout: number | undefined;

    const connectWebSocket = () => {
      if (!isActive) return;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('WebSocket connected');
        setWsConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const message: WebSocketMessage = JSON.parse(event.data);
          if (message.type === 'reading' && message.gateway_id) {
            const { gateway_id, data } = message;

            setReadings(prev => {
              const prevReading = prev[gateway_id];
              const newReading: GatewayReading = {
                gateway_id,
                ai1: data.AI1 ?? null,
                ai2: data.AI2 ?? null,
                ai3: data.AI3 ?? null,
                timestamp: data.timestamp || new Date().toISOString(),
                trend: {
                  ai1: getTrend(prevReading?.ai1, data.AI1),
                  ai2: getTrend(prevReading?.ai2, data.AI2),
                  ai3: getTrend(prevReading?.ai3, data.AI3),
                },
              };
              return { ...prev, [gateway_id]: newReading };
            });
            setLastUpdate(new Date());
          }
        } catch (error) {
          console.error('Error parsing WebSocket message:', error);
        }
      };

      ws.onclose = () => {
        console.log('WebSocket disconnected');
        setWsConnected(false);
        // Reconnect after 3 seconds
        if (!isActive) return;
        reconnectTimeout = window.setTimeout(connectWebSocket, 3000);
      };

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        ws.close();
      };
    };

    connectWebSocket();

    // Polling fallback every 5 seconds
    const pollInterval = setInterval(fetchInitialReadings, 5000);
    const statusInterval = setInterval(fetchGatewayStatus, 5000);

    return () => {
      isActive = false;
      clearInterval(pollInterval);
      clearInterval(statusInterval);
      if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [authLoading, isAuthenticated, setLocation, gateways, gatewaysLoading]);

  const getTrend = (prev: number | null | undefined, current: number | null | undefined): 'up' | 'down' | 'stable' => {
    if (prev === null || prev === undefined || current === null || current === undefined) return 'stable';
    if (current > prev + 0.05) return 'up';
    if (current < prev - 0.05) return 'down';
    return 'stable';
  };

  const TrendIcon = ({ trend }: { trend: 'up' | 'down' | 'stable' }) => {
    if (trend === 'up') return <TrendingUp className="w-4 h-4 text-[#6c7293]" />;
    if (trend === 'down') return <TrendingDown className="w-4 h-4 text-[#cc0000]" />;
    return <Minus className="w-4 h-4 text-[#9499b7]/70" />;
  };

  const formatValue = (value: number | null): string => {
    if (value === null) return '--';
    return value.toFixed(2);
  };

  const formatTime = (timestamp: string | undefined): string => {
    if (!timestamp) return '--';
    try {
      const date = new Date(timestamp);
      const dateStr = date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
      const timeStr = date.toLocaleTimeString();
      return `${dateStr} ${timeStr}`;
    } catch {
      return '--';
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="flex items-center gap-3 text-[#3d4468]">
          <RefreshCw className="w-5 h-5 animate-spin text-[#cc0000]" />
          <span className="text-sm">Loading…</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  // Helper function to get gateway name (custom or default)
  const getGatewayName = (gatewayId: string): string => {
    if (gatewayNames[gatewayId]) return gatewayNames[gatewayId];
    const gateway = gateways.find(g => g.id === gatewayId);
    return gateway?.defaultName || gatewayId;
  };

  // Color classes helper — all palette-aligned, no tailwind color backgrounds
  const getColorClasses = (_color: string) => {
    return { bg: '', light: '', text: 'text-[#6c7293]', border: '' };
  };

  // Show loading state while gateways are being fetched
  if (gatewaysLoading) {
    return (
      <Layout title="Live Sensor Feed">
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gradient-to-br from-[#3d4468] to-[#6c7293] flex items-center justify-center animate-pulse">
              <Radio className="w-8 h-8 text-[#FFFDF7]" />
            </div>
            <h2 className="text-xl font-semibold text-[#3d4468] mb-2">Loading Districts...</h2>
            <p className="text-[#9499b7]">Connecting to sensor network</p>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="Live Feed & Radar Monitor">
      <div className="space-y-6">
        {/* Tab Switcher */}
        <div className="mcc-tab-bar">
          <button className="mcc-tab mcc-tab-active">
            <Radio className="w-4 h-4" />
            Live Sensor Feed
          </button>
          <button
            onClick={() => setLocation('/radar-monitor')}
            className="mcc-tab"
          >
            <Gauge className="w-4 h-4" />
            Radar Monitor
          </button>
        </div>

        {/* Header with Connection Status */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl neu-raised bg-gradient-to-br from-[#3d4468] to-[#6c7293] flex items-center justify-center">
              <Radio className="w-6 h-6 text-[#FFFDF7]" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#3d4468]">Live Sensor Feed</h2>
              <p className="text-sm text-[#9499b7]">Real-time AI1, AI2, AI3 readings from districts</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className={`flex items-center gap-2 px-3 py-2 rounded-lg neu-badge text-[#6c7293]`}>
              {wsConnected ? (
                <Wifi className="w-4 h-4" />
              ) : (
                <WifiOff className="w-4 h-4" />
              )}
              <span className="text-sm font-medium">
                {wsConnected ? 'Live' : 'Reconnecting...'}
              </span>
            </div>

            {lastUpdate && (
              <div className="flex items-center gap-2 text-[#9499b7] text-sm">
                <Clock className="w-4 h-4" />
                Last update: {lastUpdate.toLocaleTimeString()}
              </div>
            )}
          </div>
        </div>

        {/* Gateways Grid */}
        <div className="grid md:grid-cols-2 gap-6">
          {gateways.map((gateway) => {
            const reading = readings[gateway.id];
            const colorClasses = getColorClasses(gateway.color);

            // Use tankCount from the dynamically loaded gateway config
            const tankCount = gateway.tankCount;

            // Get MQTT connection status from backend
            // Gateway is online only if last_seen is within 60 seconds
            const status = gatewayStatus[gateway.id];
            const now = new Date();
            const isOnline = isGatewayOnlineFromLastSeen(status?.last_seen, now);
            const lastSeenText = MASVINGO_GATEWAY_IDS.has(gateway.id)
              ? formatMasvingoLastSeenText(status?.last_seen, now)
              : formatLastSeenText(status?.last_seen, now);

            return (
              <div key={gateway.id} className="neu-card rounded-2xl overflow-hidden">
                <div className="p-6 relative z-10">
                  {/* Gateway Header */}
                  <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-lg neu-raised bg-gradient-to-br from-[#3d4468] to-[#6c7293] flex items-center justify-center`}>
                        <Activity className="w-5 h-5 text-[#FFFDF7]" />
                      </div>
                      <div>
                        <h2 className="text-lg font-semibold text-[#3d4468]">{getGatewayName(gateway.id)}</h2>
                        <p className="text-xs text-[#9499b7] font-mono">{gateway.id}</p>
                      </div>
                    </div>
                    {/* MQTT Connection Status from Backend */}
                    <span className={isOnline ? 'status-online' : 'status-offline'}>
                      {isOnline ? 'ONLINE' : 'OFFLINE'}
                    </span>
                  </div>

                  {/* AI Readings */}
                  <div className={`grid ${tankCount === 2 ? 'grid-cols-2' : 'grid-cols-3'} gap-4`}>
                    {/* AI1 */}
                    <div className={`p-4 rounded-xl neu-card-sm hover:scale-[1.02]`}>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-1">
                          {editingSensor === `${gateway.id}_ai1` && !isViewer ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={tempSensorName}
                                onChange={(e) => setTempSensorName(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && saveSensorName()}
                                className="w-20 px-1 py-0.5 text-xs border rounded focus:outline-none focus:ring-1"
                                autoFocus
                              />
                              <button onClick={saveSensorName} className="text-[#6c7293] hover:text-[#3d4468]">
                                <Check className="w-3 h-3" />
                              </button>
                              <button onClick={cancelEditingSensor} className="text-[#9499b7] hover:text-[#cc0000]">
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <>
                              <span className="text-xs font-medium text-[#6c7293]">{getSensorNameLive(gateway.id, 'ai1')}</span>
                              {!isViewer && (
                                <button onClick={() => startEditingSensor(gateway.id, 'ai1')} className="text-[#9499b7]/70 hover:text-[#6c7293]">
                                  <Pencil className="w-3 h-3" />
                                </button>
                              )}
                            </>
                          )}
                          <span className="text-xs text-[#9499b7]/70 ml-1">(AI1)</span>
                        </div>
                        {reading && <TrendIcon trend={reading.trend.ai1} />}
                      </div>
                      <div className="flex items-baseline gap-1">
                        <span className={`text-2xl font-bold ${reading?.ai1 === null || reading?.ai1 === undefined
                            ? 'text-[#9499b7]/70'
                            : isOnline ? 'text-[#3d4468]' : 'text-[#cc0000]'
                          }`}>
                          {formatMetersWithSensor(reading?.ai1 ?? null, gateway.id, 'ai1')}
                        </span>
                        <span className="text-xs text-[#9499b7]">m</span>
                      </div>
                      <div className="mt-2 flex items-center gap-1">
                        <Gauge className="w-3 h-3 text-[#9499b7]/70" />
                        <span className="text-xs text-[#9499b7]">Level</span>
                      </div>
                    </div>

                    {/* AI2 */}
                    <div className={`p-4 rounded-xl neu-card-sm hover:scale-[1.02]`}>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-1">
                          {editingSensor === `${gateway.id}_ai2` && !isViewer ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={tempSensorName}
                                onChange={(e) => setTempSensorName(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && saveSensorName()}
                                className="w-20 px-1 py-0.5 text-xs border rounded focus:outline-none focus:ring-1"
                                autoFocus
                              />
                              <button onClick={saveSensorName} className="text-[#6c7293] hover:text-[#3d4468]">
                                <Check className="w-3 h-3" />
                              </button>
                              <button onClick={cancelEditingSensor} className="text-[#9499b7] hover:text-[#cc0000]">
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <>
                              <span className="text-xs font-medium text-[#6c7293]">{getSensorNameLive(gateway.id, 'ai2')}</span>
                              {!isViewer && (
                                <button onClick={() => startEditingSensor(gateway.id, 'ai2')} className="text-[#9499b7]/70 hover:text-[#6c7293]">
                                  <Pencil className="w-3 h-3" />
                                </button>
                              )}
                            </>
                          )}
                          <span className="text-xs text-[#9499b7]/70 ml-1">(AI2)</span>
                        </div>
                        {reading && <TrendIcon trend={reading.trend.ai2} />}
                      </div>
                      <div className="flex items-baseline gap-1">
                        <span className={`text-2xl font-bold ${reading?.ai2 === null || reading?.ai2 === undefined
                            ? 'text-[#9499b7]/70'
                            : isOnline ? 'text-[#3d4468]' : 'text-[#cc0000]'
                          }`}>
                          {formatMetersWithSensor(reading?.ai2 ?? null, gateway.id, 'ai2')}
                        </span>
                        <span className="text-xs text-[#9499b7]">m</span>
                      </div>
                      <div className="mt-2 flex items-center gap-1">
                        <Thermometer className="w-3 h-3 text-[#9499b7]/70" />
                        <span className="text-xs text-[#9499b7]">Level</span>
                      </div>
                    </div>

                    {/* AI3 - Only show if gateway has 3 or more tanks */}
                    {tankCount >= 3 && (
                      <div className={`p-4 rounded-xl neu-card-sm hover:scale-[1.02]`}>
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-1">
                            {editingSensor === `${gateway.id}_ai3` && !isViewer ? (
                              <div className="flex items-center gap-1">
                                <input
                                  type="text"
                                  value={tempSensorName}
                                  onChange={(e) => setTempSensorName(e.target.value)}
                                  onKeyDown={(e) => e.key === 'Enter' && saveSensorName()}
                                  className="w-20 px-1 py-0.5 text-xs border rounded focus:outline-none focus:ring-1"
                                  autoFocus
                                />
                                <button onClick={saveSensorName} className="text-[#6c7293] hover:text-[#3d4468]">
                                  <Check className="w-3 h-3" />
                                </button>
                                <button onClick={cancelEditingSensor} className="text-[#9499b7] hover:text-[#cc0000]">
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <>
                                <span className="text-xs font-medium text-[#6c7293]">{getSensorNameLive(gateway.id, 'ai3')}</span>
                                {!isViewer && (
                                  <button onClick={() => startEditingSensor(gateway.id, 'ai3')} className="text-[#9499b7]/70 hover:text-[#6c7293]">
                                    <Pencil className="w-3 h-3" />
                                  </button>
                                )}
                              </>
                            )}
                            <span className="text-xs text-[#9499b7]/70 ml-1">(AI3)</span>
                          </div>
                          {reading && <TrendIcon trend={reading.trend.ai3} />}
                        </div>
                        <div className="flex items-baseline gap-1">
                          <span className={`text-2xl font-bold ${reading?.ai3 === null || reading?.ai3 === undefined
                              ? 'text-[#9499b7]/70'
                              : isOnline ? 'text-[#3d4468]' : 'text-[#cc0000]'
                            }`}>
                            {formatMetersWithSensor(reading?.ai3 ?? null, gateway.id, 'ai3')}
                          </span>
                          <span className="text-xs text-[#9499b7]">m</span>
                        </div>
                        <div className="mt-2 flex items-center gap-1">
                          <Droplets className="w-3 h-3 text-[#9499b7]/70" />
                          <span className="text-xs text-[#9499b7]">Level</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Timestamp */}
                  <div className="mt-4 pt-4 flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#6c7293]">Last Reading</span>
                    <span className="text-xs font-bold font-mono text-[#6c7293]">
                      {formatTime(reading?.timestamp)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#9499b7]">Last Seen</span>
                    <span className="text-xs font-bold text-[#9499b7]">
                      {lastSeenText}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

      </div>
    </Layout>
  );
}
