/**
 * Radar Monitor Page - Live Gateway Sensor Monitoring
 * Real-time water level monitoring with AI1, AI2, AI3 from selected gateway
 * Converts 4-20mA signal to 0-10m water level
 */

import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { useDevices } from "@/hooks/useApi";
import { getToken, API_BASE_URL, WS_BASE_URL, getUserSettings, saveUserSettings, syncTankSettings } from "@/lib/api";
import Layout from "@/components/Layout";
import { OceanWave } from "@/components/ui/ocean-wave";
import { AnimatedList } from "@/components/ui/animated-list";
import { WaterTank } from "@/components/charts";
import {
  Radio,
  Droplets,
  AlertTriangle,
  CheckCircle,
  Clock,
  Gauge,
  RefreshCw,
  Settings,
  Database,
  Loader2,
  Wifi,
  WifiOff,
} from "lucide-react";

// Gateway interface from API
interface GatewayConfig {
  id: string;
  defaultName: string;
  tankCount: number;
}

// Tank/Sensor configuration for each AI input
const TANK_CONFIG = [
  { ai: 'ai1', defaultName: 'Tank 1 - Main Reservoir', color: 'blue' },
  { ai: 'ai2', defaultName: 'Tank 2 - Distribution', color: 'cyan' },
  { ai: 'ai3', defaultName: 'Tank 3 - Storage', color: 'emerald' },
];

// Custom names storage keys
const GATEWAY_NAMES_KEY = 'hydrocloud_gateway_names';
const SENSOR_NAMES_KEY = 'hydrocloud_sensor_names';

// Cross-page sync events (same tab). Cross-tab is handled via the `storage` event.
const SENSOR_SETTINGS_UPDATED_EVENT = 'hydrocloud-settings-updated';
const SENSOR_NAMES_UPDATED_EVENT = 'hydrocloud-sensor-names-updated';
const GATEWAY_NAMES_UPDATED_EVENT = 'hydrocloud-gateway-names-updated';

// Type for custom names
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

// Save custom names to localStorage
function saveGatewayNames(names: CustomNames): void {
  localStorage.setItem(GATEWAY_NAMES_KEY, JSON.stringify(names));
}

function saveSensorNames(names: CustomNames): void {
  localStorage.setItem(SENSOR_NAMES_KEY, JSON.stringify(names));
}

// Get gateway name (custom or default)
function getGatewayName(gatewayId: string, customNames: CustomNames, gateways: GatewayConfig[]): string {
  if (customNames[gatewayId]) return customNames[gatewayId];
  const gateway = gateways.find(g => g.id === gatewayId);
  return gateway?.defaultName || `District ${gatewayId.slice(-4)}`;
}

// Get sensor name (custom or default) - key format: "gatewayId_sensorId"
function getSensorName(gatewayId: string, sensorId: string, customNames: CustomNames): string {
  const key = `${gatewayId}_${sensorId}`;
  if (customNames[key]) return customNames[key];
  const sensor = TANK_CONFIG.find(t => t.ai === sensorId);
  return sensor?.defaultName || sensorId.toUpperCase();
}

// Sensor settings per tank
interface TankSettings {
  tankHeight: number; // E - total tank height in meters (also = max distance at 4mA)
  tankRadius: number; // in meters for volume calculation
  invertLevelAlarm: number; // low level alarm threshold in meters     (25% = 2.5m)
  almostFullAlarm?: number;  // almost-full alarm threshold in meters  (75% = 7.5m)
  fullSupplyAlarm: number;  // overflow alarm threshold in meters     (80% = 8.0m)
}

// All sensor settings (keyed by gatewayId_ai format, e.g., "9YA123F0TFZ69A7T_ai1")
type AllSensorSettings = Record<string, TankSettings>;

const DEFAULT_TANK_SETTINGS: TankSettings = {
  tankHeight: 10.0, // 10m tank height (E) - also max distance at 4mA
  tankRadius: 2.5, // 2.5m radius
  invertLevelAlarm: 2.5, // Low alert at 25%  (2.5m of 10m)
  almostFullAlarm: 7.5,  // Almost-full alert at 75% (7.5m of 10m)
  fullSupplyAlarm: 8.0,  // Overflow alert at 80%    (8.0m of 10m)
};

// Helper function to generate settings key
function getSettingsKey(gatewayId: string, aiId: string): string {
  return `${gatewayId}_${aiId}`;
}

// Helper function to get sensor-specific settings with fallback to defaults
function getSensorSettings(gatewayId: string, aiId: string, allSettings: AllSensorSettings): TankSettings {
  const key = getSettingsKey(gatewayId, aiId);
  return allSettings[key] || DEFAULT_TANK_SETTINGS;
}

// Storage key for sensor settings
const SENSOR_SETTINGS_KEY = 'hydrocloud_sensor_settings';

// Load sensor settings from localStorage
function loadSensorSettings(): AllSensorSettings {
  try {
    const stored = localStorage.getItem(SENSOR_SETTINGS_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch { }
  return {};
}

// Save sensor settings to localStorage
function saveSensorSettings(settings: AllSensorSettings): void {
  localStorage.setItem(SENSOR_SETTINGS_KEY, JSON.stringify(settings));
}

// Convert 4-20mA signal to distance D (Holykell HR2000 Radar Sensor)
// Distance mode formula from OCR:
// Analog value = 16mA / span × measured distance + 4mA
// Rearranged: Distance = (mA - 4) × tankHeight / 16
// Where tankHeight = span (max measurable distance at 4mA)
// Returns null if sensor is offline (mA is null, undefined, 0, or < 4mA)

function mAToDistanceWithSettings(mA: number | null, tankHeight: number): number | null {
  // Treat null, undefined, or 0 as sensor offline
  if (mA === null || mA === undefined || mA === 0) return null;
  // Values below 4mA indicate sensor error/offline
  if (mA < 4) return null;
  // Clamp mA to max valid range
  const clampedMA = Math.min(20, mA);
  // Distance = (mA - 4) × tankHeight / 16
  const distance = ((clampedMA - 4) / 16) * tankHeight;
  return Math.round(distance * 100) / 100; // Round to 2 decimal places
}

// Legacy function for backward compatibility (uses default 10m span)
function mAToDistance(mA: number | null, tankHeight: number = 10): number | null {
  return mAToDistanceWithSettings(mA, tankHeight);
}

// Calculate actual water level: Level = E - D
// E = Tank Height, D = Distance from sensor to water
// Returns null if sensor is offline
function calculateWaterLevel(distance: number | null, tankHeight: number): number | null {
  if (distance === null) return null;
  const level = tankHeight - distance;
  // Ensure level is not negative
  return Math.max(0, Math.round(level * 100) / 100);
}

// Convert level to percentage based on tank height
// Returns null if sensor is offline
function levelToPercent(level: number | null, tankHeight: number = 10): number | null {
  if (level === null) return null;
  // Calculate percentage: how full is the tank
  const percent = (level / tankHeight) * 100;
  return Math.round(Math.min(100, Math.max(0, percent)) * 10) / 10;
}

// Calculate volume from level and tank radius (cylindrical tank)
// Volume = π × r² × h (in cubic meters)
// Returns null if sensor is offline
function calculateVolume(level: number | null, radius: number): number | null {
  if (level === null) return null;
  const volume = Math.PI * radius * radius * level;
  return Math.round(volume * 100) / 100; // Round to 2 decimal places
}

// Format volume display
function formatVolume(volume: number | null): string {
  if (volume === null) return '--';
  if (volume >= 1000) {
    return `${(volume / 1000).toFixed(2)} ML`; // Megalitres
  }
  return `${volume.toFixed(2)} m³`;
}

// Status badge colors
const statusColors = {
  online: "neu-badge text-[#6c7293]",
  offline: "neu-badge text-[#9499b7]",
};

interface GatewayReading {
  gateway_id: string;
  ai1: number | null;
  ai2: number | null;
  ai3: number | null;
  timestamp: string;
}

interface GatewayStatus {
  gateway_id: string;
  is_online: boolean;
  last_seen: string;
  message_count: number;
}

export default function RadarMonitor() {
  const [, setLocation] = useLocation();
  const { isAuthenticated, isViewer, isLoading: authLoading } = useAuth();

  // Fetch real devices from API
  const { devices: apiDevices, loading: devicesLoading } = useDevices();

  // Dynamic gateways loaded from API
  const [gateways, setGateways] = useState<GatewayConfig[]>([]);
  const [gatewaysLoading, setGatewaysLoading] = useState(true);

  // Selected gateway
  const [selectedGateway, setSelectedGateway] = useState<string>('');

  // Gateway readings state
  const [readings, setReadings] = useState<Record<string, GatewayReading>>({});

  // Gateway MQTT connection status
  const [gatewayStatus, setGatewayStatus] = useState<Record<string, GatewayStatus>>({});

  // WebSocket connection state
  const [wsConnected, setWsConnected] = useState(false);

  // Custom names state
  const [gatewayNames, setGatewayNames] = useState<CustomNames>(loadGatewayNames);
  const [sensorNames, setSensorNames] = useState<CustomNames>(loadSensorNames);

  // Editing state for names
  const [editingGateway, setEditingGateway] = useState<string | null>(null);
  const [editingSensor, setEditingSensor] = useState<string | null>(null);
  const [tempName, setTempName] = useState('');

  // Load gateways from API on mount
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
          console.log('[RadarMonitor] Loaded gateways from API:', data);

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
          const gatewayConfigs: GatewayConfig[] = data.map((gw, index) => ({
            id: gw.gateway_id,
            defaultName: KNOWN_GATEWAY_NAMES[gw.gateway_id] ?? `District ${index + 1}`,
            tankCount: KNOWN_TANK_COUNTS[gw.gateway_id] ?? 3,
          }));

          setGateways(gatewayConfigs);

          // Select first gateway if none selected
          if (gatewayConfigs.length > 0 && !selectedGateway) {
            setSelectedGateway(gatewayConfigs[0].id);
          }
        } else {
          console.error('[RadarMonitor] Failed to load gateways:', response.status);
        }
      } catch (error) {
        console.error('[RadarMonitor] Error loading gateways:', error);
      } finally {
        setGatewaysLoading(false);
      }
    };

    loadGateways();
  }, []);

  // Helper functions to get names
  const getGwName = useCallback((gatewayId: string) => getGatewayName(gatewayId, gatewayNames, gateways), [gatewayNames, gateways]);
  const getSensorN = useCallback((gatewayId: string, sensorId: string) => getSensorName(gatewayId, sensorId, sensorNames), [sensorNames]);

  // Debounce timer for backend sync
  const syncTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Sync settings to backend (debounced) - defined early so name update functions can use it
  const syncToBackend = useCallback((settings: {
    gatewayNames?: CustomNames;
    sensorNames?: CustomNames;
    sensorSettings?: AllSensorSettings;
  }) => {
    // Clear existing timer
    if (syncTimerRef.current) {
      clearTimeout(syncTimerRef.current);
    }

    console.log('[Settings] Queueing backend sync...', settings);

    // Debounce backend sync by 1 second
    syncTimerRef.current = setTimeout(async () => {
      try {
        console.log('[Settings] Syncing to backend...');

        // Save to user settings table
        const result = await saveUserSettings({
          gateway_names: settings.gatewayNames,
          sensor_names: settings.sensorNames,
          sensor_settings: settings.sensorSettings,
        });
        console.log('[Settings] Synced to backend successfully:', result);

        // Also sync tank settings to devices table (for ingestion to use correct heights)
        if (settings.sensorSettings) {
          await syncTankSettings(settings.sensorSettings);
          console.log('[Settings] Synced tank settings to devices');
        }
      } catch (error) {
        console.error('[Settings] Backend sync failed:', error);
      }
    }, 1000);
  }, []);

  // Update gateway name (with backend sync)
  const updateGatewayName = useCallback((gatewayId: string, name: string) => {
    const newNames = { ...gatewayNames, [gatewayId]: name };
    setGatewayNames(newNames);
    saveGatewayNames(newNames);
    window.dispatchEvent(new CustomEvent(GATEWAY_NAMES_UPDATED_EVENT, { detail: newNames }));
    syncToBackend({ gatewayNames: newNames });
  }, [gatewayNames, syncToBackend]);

  // Update sensor name (with backend sync)
  const updateSensorName = useCallback((gatewayId: string, sensorId: string, name: string) => {
    const key = `${gatewayId}_${sensorId}`;
    const newNames = { ...sensorNames, [key]: name };
    setSensorNames(newNames);
    saveSensorNames(newNames);
    window.dispatchEvent(new CustomEvent(SENSOR_NAMES_UPDATED_EVENT, { detail: newNames }));
    syncToBackend({ sensorNames: newNames });
  }, [sensorNames, syncToBackend]);

  // Last update time
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);

  // Sensor settings state - per sensor (loaded from localStorage, synced with backend)
  const [sensorSettings, setSensorSettings] = useState<AllSensorSettings>(() => loadSensorSettings());
  const [settingsChanged, setSettingsChanged] = useState(false);
  const [settingsLoading, setSettingsLoading] = useState(false);

  // Load settings from backend on mount (for cross-device sync)
  useEffect(() => {
    const loadFromBackend = async () => {
      try {
        setSettingsLoading(true);
        console.log('[Settings] Loading from backend...');
        const backendSettings = await getUserSettings();
        console.log('[Settings] Loaded from backend:', backendSettings);

        // Merge backend settings with defaults, preferring backend values
        if (backendSettings.gateway_names && Object.keys(backendSettings.gateway_names).length > 0) {
          setGatewayNames(backendSettings.gateway_names);
          saveGatewayNames(backendSettings.gateway_names); // Also save to localStorage
          window.dispatchEvent(new CustomEvent(GATEWAY_NAMES_UPDATED_EVENT, { detail: backendSettings.gateway_names }));
        }
        if (backendSettings.sensor_names && Object.keys(backendSettings.sensor_names).length > 0) {
          setSensorNames(backendSettings.sensor_names);
          saveSensorNames(backendSettings.sensor_names);
          window.dispatchEvent(new CustomEvent(SENSOR_NAMES_UPDATED_EVENT, { detail: backendSettings.sensor_names }));
        }
        if (backendSettings.sensor_settings && Object.keys(backendSettings.sensor_settings).length > 0) {
          // Backend settings already use gatewayId_ai format
          console.log('[Settings] Backend sensor settings:', backendSettings.sensor_settings);
          setSensorSettings(backendSettings.sensor_settings);
          saveSensorSettings(backendSettings.sensor_settings);
          window.dispatchEvent(new CustomEvent(SENSOR_SETTINGS_UPDATED_EVENT, { detail: backendSettings.sensor_settings }));
        }
      } catch (error) {
        console.error('[Settings] Backend sync failed:', error);
      } finally {
        setSettingsLoading(false);
      }
    };

    // Wait for auth to finish loading, then check if authenticated
    if (authLoading || !isAuthenticated) return;
    console.log('[Settings] Auth ready, loading backend settings...');
    loadFromBackend();
    // Poll every 30 s so viewer sees name changes from the main account live.
    const poll = setInterval(loadFromBackend, 30_000);
    return () => clearInterval(poll);
  }, [authLoading, isAuthenticated]);

  // Helper to update a single sensor's settings and auto-save
  const updateSensorSetting = (gatewayId: string, ai: string, field: keyof TankSettings, value: number) => {
    const key = getSettingsKey(gatewayId, ai);
    setSensorSettings(prev => {
      const currentSettings = prev[key] || DEFAULT_TANK_SETTINGS;
      const newSettings = {
        ...prev,
        [key]: {
          ...currentSettings,
          [field]: value,
        },
      };
      // Auto-save to localStorage immediately
      saveSensorSettings(newSettings);
      // Trigger sync event for other pages (LiveFeed)
      window.dispatchEvent(new CustomEvent(SENSOR_SETTINGS_UPDATED_EVENT, { detail: newSettings }));
      // Sync to backend (debounced)
      syncToBackend({ sensorSettings: newSettings });
      return newSettings;
    });
    setSettingsChanged(true);
  };

  // Manual save button handler (still useful for explicit user confirmation)
  const handleSaveSettings = useCallback(() => {
    saveSensorSettings(sensorSettings);
    setSettingsChanged(false);
    // Trigger a custom event so LiveFeed can sync
    window.dispatchEvent(new CustomEvent(SENSOR_SETTINGS_UPDATED_EVENT, { detail: sensorSettings }));
    // Immediate sync to backend
    syncToBackend({ sensorSettings, gatewayNames, sensorNames });
  }, [sensorSettings, gatewayNames, sensorNames, syncToBackend]);

  // Listen for sync events from other pages (LiveFeed / LevelSensorSettings)
  useEffect(() => {
    const handleSensorSettingsUpdate = (event: CustomEvent<AllSensorSettings>) => {
      setSensorSettings(event.detail);
      saveSensorSettings(event.detail);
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
          const next = JSON.parse(event.newValue) as AllSensorSettings;
          setSensorSettings(next);
          return;
        }
        if (event.key === SENSOR_NAMES_KEY && event.newValue) {
          const next = JSON.parse(event.newValue) as CustomNames;
          setSensorNames(next);
          return;
        }
        if (event.key === GATEWAY_NAMES_KEY && event.newValue) {
          const next = JSON.parse(event.newValue) as CustomNames;
          setGatewayNames(next);
          return;
        }
      } catch {
        // ignore malformed data
      }
    };

    window.addEventListener(SENSOR_SETTINGS_UPDATED_EVENT, handleSensorSettingsUpdate as EventListener);
    window.addEventListener(SENSOR_NAMES_UPDATED_EVENT, handleSensorNamesUpdate as EventListener);
    window.addEventListener(GATEWAY_NAMES_UPDATED_EVENT, handleGatewayNamesUpdate as EventListener);
    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener(SENSOR_SETTINGS_UPDATED_EVENT, handleSensorSettingsUpdate as EventListener);
      window.removeEventListener(SENSOR_NAMES_UPDATED_EVENT, handleSensorNamesUpdate as EventListener);
      window.removeEventListener(GATEWAY_NAMES_UPDATED_EVENT, handleGatewayNamesUpdate as EventListener);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      setLocation("/");
    }
  }, [authLoading, isAuthenticated, setLocation]);

  // Fetch readings from API
  const fetchReadings = useCallback(async () => {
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
            },
          }));
          setLastUpdate(new Date());
        }
      } catch (error) {
        console.error(`Error fetching reading for ${gateway.id}:`, error);
      }
    }
  }, [API_BASE_URL, gateways]);

  // Fetch gateway status from MQTT listener
  const fetchGatewayStatus = useCallback(async () => {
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
  }, [API_BASE_URL]);

  // Poll readings and setup WebSocket
  useEffect(() => {
    // Initial fetch
    fetchReadings();
    fetchGatewayStatus();

    // Connect to WebSocket for real-time updates
    const wsUrl = `${WS_BASE_URL}/ws/readings/`;

    let ws: WebSocket | null = null;
    let reconnectTimeout: ReturnType<typeof setTimeout> | undefined;
    let isActive = true;

    const connectWebSocket = () => {
      if (!isActive) return;
      ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        console.log('WebSocket connected');
        setWsConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          if (message.type === 'reading' && message.gateway_id) {
            const { gateway_id, data } = message;
            setReadings(prev => ({
              ...prev,
              [gateway_id]: {
                gateway_id,
                ai1: data.AI1 ?? null,
                ai2: data.AI2 ?? null,
                ai3: data.AI3 ?? null,
                timestamp: data.timestamp || new Date().toISOString(),
              },
            }));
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
        reconnectTimeout = setTimeout(connectWebSocket, 3000);
      };

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        ws?.close();
      };
    };

    connectWebSocket();

    // Polling fallback every 5 seconds
    const pollInterval = setInterval(fetchReadings, 5000);
    const statusInterval = setInterval(fetchGatewayStatus, 5000);

    return () => {
      isActive = false;
      clearInterval(pollInterval);
      clearInterval(statusInterval);
      if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
      }
      ws?.close();
    };
  }, [fetchReadings, fetchGatewayStatus]);

  // Get current gateway config and reading
  const currentGatewayConfig = gateways.find(g => g.id === selectedGateway);
  const currentReading = readings[selectedGateway];
  const tankCount = currentGatewayConfig?.tankCount ?? 3;

  // Calculate levels for each AI input (filtered by gateway tank count)
  const tankLevels = useMemo(() => {
    const tanksToShow = TANK_CONFIG.slice(0, tankCount);

    if (!currentReading) {
      return tanksToShow.map(config => {
        const tankSetting = getSensorSettings(selectedGateway, config.ai, sensorSettings);
        const name = getSensorN(selectedGateway, config.ai);
        return {
          ...config,
          name, // Use custom name
          mA: null as number | null,
          distance: null, // D - distance from sensor to water (null = offline)
          level: null, // E - D = actual water level (null = offline)
          percent: null,
          volume: null,
          lowAlarm: false,
          almostFullAlarm: false,
          highAlarm: false,
          settings: tankSetting,
          isOffline: true, // Flag to indicate sensor is offline
        };
      });
    }

    return tanksToShow.map(config => {
      const mA = currentReading[config.ai as keyof GatewayReading] as number | null;
      const tankSetting = getSensorSettings(selectedGateway, config.ai, sensorSettings);
      const name = getSensorN(selectedGateway, config.ai);
      // Distance = (mA - 4) × tankHeight / 16 (distance mode formula)
      // Returns null if sensor is offline (mA is 0, null, or < 4mA)
      const distance = mAToDistanceWithSettings(mA, tankSetting.tankHeight);
      // Level = E - D (tank height minus distance)
      const level = calculateWaterLevel(distance, tankSetting.tankHeight);
      const percent = levelToPercent(level, tankSetting.tankHeight);
      const volume = calculateVolume(level, tankSetting.tankRadius);
      // Only check alarms if sensor is online (level is not null)
      const lowAlarm = level !== null && level <= tankSetting.invertLevelAlarm;
      const almostFullAlarm = level !== null && level >= (tankSetting.almostFullAlarm ?? 7.5) && level < tankSetting.fullSupplyAlarm;
      const highAlarm = level !== null && level >= tankSetting.fullSupplyAlarm;
      const isOffline = level === null;
      return {
        ...config,
        name, // Use custom name
        mA,
        distance,
        level,
        percent,
        volume,
        lowAlarm,
        almostFullAlarm,
        highAlarm,
        settings: tankSetting,
        isOffline,
      };
    });
  }, [currentReading, tankCount, sensorSettings, getSensorN, selectedGateway]);

  // Early returns AFTER all hooks
  if (!isAuthenticated) {
    return null;
  }

  // Show loading state while gateways are being fetched
  if (gatewaysLoading) {
    return (
      <Layout title="Live Feed & Radar Monitor" breadcrumb="Home / Live Feed & Radar Monitor">
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center animate-pulse">
              <Radio className="w-8 h-8 text-[#FFFDF7]" />
            </div>
            <h2 className="text-xl font-semibold text-foreground mb-2">Detecting Radar Devices...</h2>
            <p className="text-muted-foreground">Connecting to Modbus gateways</p>
          </div>
        </div>
      </Layout>
    );
  }

  // Show message if no gateways found
  if (gateways.length === 0) {
    return (
      <Layout title="Live Feed & Radar Monitor" breadcrumb="Home / Live Feed & Radar Monitor">
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-[#bec3cf] flex items-center justify-center">
              <WifiOff className="w-8 h-8 text-[#9499b7]/70" />
            </div>
            <h2 className="text-xl font-semibold text-foreground mb-2">No Radar Devices Found</h2>
            <p className="text-muted-foreground mb-4">No Modbus gateways are currently connected</p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 neu-btn text-[#3d4468] rounded-lg transition-all"
            >
              Refresh
            </button>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="Live Feed & Radar Monitor" breadcrumb="Home / Live Feed & Radar Monitor">
      <div className="space-y-6">
        {/* Tab Switcher */}
        <div className="mcc-tab-bar">
          <button onClick={() => setLocation('/live-feed')} className="mcc-tab">
            <Radio className="w-4 h-4" />
            Live Sensor Feed
          </button>
          <button className="mcc-tab mcc-tab-active">
            <Gauge className="w-4 h-4" />
            Radar Monitor
          </button>
        </div>

        <AnimatedList className="space-y-6 animate-fade-in-up" delay={200}>
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-xl neu-raised bg-gradient-to-br from-[#3d4468] to-[#6c7293] flex items-center justify-center flex-shrink-0">
                <Radio className="w-7 h-7 text-[#FFFDF7]" />
              </div>
              <div className="min-w-0">
                <h1 className="text-2xl font-bold text-foreground">
                  Live Device Monitor
                </h1>
                <p className="text-muted-foreground">
                  Real-time API Device Readings
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {/* Connection Status */}
              <div className={`flex items-center gap-2 px-4 py-2 rounded-xl neu-badge`}>
                <div className={`w-2 h-2 rounded-full ${wsConnected ? "bg-emerald-500 animate-pulse" : "bg-amber-500"}`} />
                <span className={`text-sm font-medium text-[#6c7293]`}>
                  {wsConnected ? "WebSocket Active" : "Polling..."}
                </span>
              </div>
            </div>
          </div>

          {/* Status Legend */}
          {
            <div className="neu-card p-4">
              <div className="flex flex-wrap items-center gap-6 text-sm">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-blue-500"></div>
                  <span className="text-[#6c7293] font-medium">Blue:</span>
                  <span className="text-[#6c7293]">Live reading (gateway online)</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-rose-500"></div>
                  <span className="text-[#6c7293] font-medium">Red:</span>
                  <span className="text-[#6c7293]">Last reading (gateway offline)</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-2xl font-bold text-[#9499b7]/70">--</span>
                  <span className="text-[#6c7293] font-medium">Dashes:</span>
                  <span className="text-[#6c7293]">No connection / Not available</span>
                </div>
              </div>
            </div>
          }

          {/* Gateway Selection Cards */}
          {
            <div className="grid sm:grid-cols-2 gap-4">
              {gateways.map((gateway, idx) => {
                const reading = readings[gateway.id];
                const isSelected = selectedGateway === gateway.id;
                // Get MQTT connection status from backend
                // Gateway is online only if last_seen is within 60 seconds
                const status = gatewayStatus[gateway.id];
                const lastSeen = status?.last_seen ? new Date(status.last_seen) : null;
                const now = new Date();
                const secondsSinceLastSeen = lastSeen ? (now.getTime() - lastSeen.getTime()) / 1000 : Infinity;
                const isOnline = secondsSinceLastSeen <= 3600; // 1 hour timeout

                return (
                  <button
                    key={gateway.id}
                    onClick={() => setSelectedGateway(gateway.id)}
                    className={`p-4 rounded-2xl text-left transition-all ${isSelected
                        ? "neu-card ring-2 ring-blue-500 "
                        : "neu-card "
                      }`}
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${isOnline
                            ? 'bg-gradient-to-br from-[#3d4468] to-[#6c7293]'
                            : 'bg-[#bec3cf]'
                          }`}>
                          {isOnline ? (
                            <Wifi className="w-5 h-5 text-[#FFFDF7]" />
                          ) : (
                            <WifiOff className="w-5 h-5 text-[#FFFDF7]" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          {editingGateway === gateway.id && !isViewer ? (
                            <input
                              type="text"
                              value={tempName}
                              onChange={(e) => setTempName(e.target.value)}
                              onBlur={() => {
                                if (tempName.trim()) {
                                  updateGatewayName(gateway.id, tempName.trim());
                                }
                                setEditingGateway(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  if (tempName.trim()) {
                                    updateGatewayName(gateway.id, tempName.trim());
                                  }
                                  setEditingGateway(null);
                                } else if (e.key === 'Escape') {
                                  setEditingGateway(null);
                                }
                              }}
                              className="font-semibold text-foreground bg-white border rounded px-2 py-0.5 text-sm w-full"
                              autoFocus
                              onClick={(e) => e.stopPropagation()}
                            />
                          ) : (
                            <p
                              className={`font-semibold text-foreground truncate ${!isViewer ? 'cursor-pointer hover:text-[#6c7293]' : ''}`}
                              onClick={!isViewer ? (e) => {
                                e.stopPropagation();
                                setTempName(getGwName(gateway.id));
                                setEditingGateway(gateway.id);
                              } : undefined}
                              title={!isViewer ? "Click to edit name" : undefined}
                            >
                              {getGwName(gateway.id)}
                            </p>
                          )}
                          <p className="text-xs text-muted-foreground font-mono">{gateway.id}</p>
                        </div>
                      </div>
                      <span className={`px-2 py-1 rounded-lg text-xs font-medium ${isOnline ? statusColors.online : statusColors.offline
                        }`}>
                        {isOnline ? 'ONLINE' : 'OFFLINE'}
                      </span>
                    </div>
                    {/* AI Readings Summary - Show calculated water level */}
                    <div className={`grid ${gateway.tankCount === 2 ? 'grid-cols-2' : 'grid-cols-3'} gap-2`}>
                      <div className="p-2 rounded-lg neu-flat">
                        <p className="text-xs text-muted-foreground truncate" title={getSensorN(gateway.id, 'ai1')}>{getSensorN(gateway.id, 'ai1').split(' - ')[0]}</p>
                        <p className={`text-lg font-bold ${!reading?.ai1 ? 'text-[#9499b7]/70' : isOnline ? 'text-blue-500' : 'text-[#cc0000]'}`}>
                          {reading?.ai1 ? `${calculateWaterLevel(mAToDistanceWithSettings(reading.ai1, getSensorSettings(gateway.id, 'ai1', sensorSettings).tankHeight), getSensorSettings(gateway.id, 'ai1', sensorSettings).tankHeight) ?? '--'}m` : '--'}
                        </p>
                      </div>
                      <div className="p-2 rounded-lg neu-flat">
                        <p className="text-xs text-muted-foreground truncate" title={getSensorN(gateway.id, 'ai2')}>{getSensorN(gateway.id, 'ai2').split(' - ')[0]}</p>
                        <p className={`text-lg font-bold ${!reading?.ai2 ? 'text-[#9499b7]/70' : isOnline ? 'text-blue-500' : 'text-[#cc0000]'}`}>
                          {reading?.ai2 ? `${calculateWaterLevel(mAToDistanceWithSettings(reading.ai2, getSensorSettings(gateway.id, 'ai2', sensorSettings).tankHeight), getSensorSettings(gateway.id, 'ai2', sensorSettings).tankHeight) ?? '--'}m` : '--'}
                        </p>
                      </div>
                      {gateway.tankCount >= 3 && (
                        <div className="p-2 rounded-lg neu-flat">
                          <p className="text-xs text-muted-foreground truncate" title={getSensorN(gateway.id, 'ai3')}>{getSensorN(gateway.id, 'ai3').split(' - ')[0]}</p>
                          <p className={`text-lg font-bold ${!reading?.ai3 ? 'text-[#9499b7]/70' : isOnline ? 'text-blue-500' : 'text-[#cc0000]'}`}>
                            {reading?.ai3 ? `${calculateWaterLevel(mAToDistanceWithSettings(reading.ai3, getSensorSettings(gateway.id, 'ai3', sensorSettings).tankHeight), getSensorSettings(gateway.id, 'ai3', sensorSettings).tankHeight) ?? '--'}m` : '--'}
                          </p>
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          }


          {/* Tank Visualization Section */}
          <div className="neu-card p-8 animate-fade-in-up delay-100">
            <div className="flex items-center justify-between gap-3 mb-8 border-b border-white/20 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl neu-raised flex items-center justify-center">
                  <Droplets className="w-5 h-5 text-cyan-600" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-[#3d4468]">Active System Tanks</h2>
                  <p className="text-xs text-muted-foreground">
                    Real-time volumetrics • Gateway: {getGwName(selectedGateway)} ({tankCount} tanks)
                  </p>
                </div>
              </div>
              {/* Gateway Quick Switch */}
              <div className="flex items-center gap-2">
                  {gateways.map((gw) => (
                    <button
                      key={gw.id}
                      onClick={() => setSelectedGateway(gw.id)}
                      className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all ${selectedGateway === gw.id
                          ? 'neu-pressed text-[#3d4468]'
                          : 'neu-flat text-[#6c7293] hover:bg-[#edf0f4]'
                        }`}
                    >
                      {getGwName(gw.id)}
                    </button>
                  ))}
                </div>
            </div>

            <div className={`grid grid-cols-1 ${tankCount === 2 ? 'md:grid-cols-2' : 'md:grid-cols-2 lg:grid-cols-3'} gap-8`}>
                {tankLevels.map((tank, idx) => (
                  <div key={tank.ai} className="relative">
                    {/* Alarm indicators */}
                    {tank.lowAlarm && (
                      <div className="absolute -top-2 -right-2 z-10">
                        <span className="flex items-center gap-1 px-2 py-1 rounded-full bg-orange-500 text-[#FFFDF7] text-xs font-bold animate-pulse">
                          <AlertTriangle className="w-3 h-3" />
                          LOW
                        </span>
                      </div>
                    )}
                    {tank.almostFullAlarm && (
                      <div className="absolute -top-2 -right-2 z-10">
                        <span className="flex items-center gap-1 px-2 py-1 rounded-full bg-orange-500 text-[#FFFDF7] text-xs font-bold">
                          <AlertTriangle className="w-3 h-3" />
                          ALMOST FULL
                        </span>
                      </div>
                    )}
                    {tank.highAlarm && (
                      <div className="absolute -top-2 -right-2 z-10">
                        <span className="flex items-center gap-1 px-2 py-1 rounded-full bg-red-600 text-[#FFFDF7] text-xs font-bold animate-pulse">
                          <AlertTriangle className="w-3 h-3" />
                          OVERFLOW
                        </span>
                      </div>
                    )}

                    {/* Show offline indicator if sensor is not sending data */}
                    {tank.isOffline && (
                      <div className="absolute -top-2 -right-2 z-10">
                        <span className="flex items-center gap-1 px-2 py-1 rounded-full bg-[#edf0f4]0 text-[#FFFDF7] text-xs font-bold">
                          <WifiOff className="w-3 h-3" />
                          OFFLINE
                        </span>
                      </div>
                    )}

                    <WaterTank
                      level={tank.percent ?? 0}
                      deviceName={tank.name}
                      title="Volume"
                      volumeLabel={
                        selectedGateway === '9YA123F0TFZ69A7T' ? '5ML' :
                        selectedGateway === 'AZ805X1845U5C7DL' ? '10ML' :
                        undefined
                      }
                      lowLevelThreshold={(tank.settings.invertLevelAlarm / tank.settings.tankHeight) * 100}
                      almostFullThreshold={((tank.settings.almostFullAlarm ?? 7.5) / tank.settings.tankHeight) * 100}
                      highLevelThreshold={(tank.settings.fullSupplyAlarm / tank.settings.tankHeight) * 100}
                      deadWaterLevel={5}
                      status={tank.isOffline ? "offline" : "online"}
                    />

                    {/* Volume and Level Display */}
                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <div className="p-3 rounded-xl text-center neu-card-sm">
                        <p className="text-xs text-muted-foreground font-medium">Level</p>
                        <p className={`text-xl font-bold ${tank.level === null ? 'text-[#9499b7]/70' :
                            tank.isOffline ? 'text-[#cc0000]' :
                              tank.lowAlarm ? 'text-[#cc0000]' :
                                tank.almostFullAlarm ? 'text-orange-500' :
                                  tank.highAlarm ? 'text-[#cc0000]' :
                                    'text-blue-500'
                          }`}>
                          {tank.level !== null ? `${tank.level.toFixed(2)} m` : '--'}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl text-center neu-card-sm">
                        <p className="text-xs text-muted-foreground font-medium">Volume</p>
                        <p className={`text-xl font-bold ${tank.level === null ? 'text-[#9499b7]/70' :
                            tank.isOffline ? 'text-[#cc0000]' :
                              tank.lowAlarm ? 'text-[#cc0000]' :
                                tank.almostFullAlarm ? 'text-orange-500' :
                                  tank.highAlarm ? 'text-[#cc0000]' :
                                    'text-blue-500'
                          }`}>
                          {formatVolume(tank.volume)}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
          </div>

          {/* Conversion Reference */}
            <div className="neu-card p-6">
              <div className="flex items-center gap-2 mb-4">
                <Gauge className="w-5 h-5 text-primary" />
                <h3 className="font-semibold text-foreground">Signal Conversion Reference</h3>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="p-4 rounded-xl neu-flat text-center">
                  <p className="text-xs text-muted-foreground mb-1">4mA (Empty)</p>
                  <p className="text-xl font-bold text-rose-600">D = 10m</p>
                  <p className="text-sm text-muted-foreground">Far from sensor</p>
                </div>
                <div className="p-4 rounded-xl neu-flat text-center">
                  <p className="text-xs text-muted-foreground mb-1">20mA (Full)</p>
                  <p className="text-xl font-bold text-emerald-600">D = 0.2m</p>
                  <p className="text-sm text-muted-foreground">Close to sensor</p>
                </div>
                <div className="p-4 rounded-xl neu-flat text-center">
                  <p className="text-xs text-muted-foreground mb-1">Tank Height (E)</p>
                  <p className="text-xl font-bold text-[#6c7293]">Per Tank</p>
                  <p className="text-sm text-[#6c7293]">Configurable</p>
                </div>
                <div className="p-4 rounded-xl neu-flat text-center">
                  <p className="text-xs text-muted-foreground mb-1">Water Level</p>
                  <p className="text-xl font-bold text-[#6c7293]">E - D</p>
                  <p className="text-sm text-[#6c7293]">Height - Distance</p>
                </div>
                <div className="p-4 rounded-xl neu-flat text-center">
                  <p className="text-xs text-muted-foreground mb-1">Last Updated</p>
                  <p className="text-xl font-bold text-foreground">
                    {lastUpdate ? lastUpdate.toLocaleTimeString() : '--:--:--'}
                  </p>
                  <p className="text-sm text-emerald-600 flex items-center justify-center gap-1">
                    <Clock className="w-3 h-3" />
                    {wsConnected ? 'Real-time' : 'Polling'}
                  </p>
                </div>
              </div>
            </div>


        </AnimatedList>
      </div>
    </Layout>
  );
}
