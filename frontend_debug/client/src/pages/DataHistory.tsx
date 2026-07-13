/**
 * Data History Page - Water Level History with Filters
 * Features: Line charts for tank levels over time, filters for gateway/sensor/time range
 */

import { useState, useEffect, useMemo } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import Layout from "@/components/Layout";
import { AnimatedList } from "@/components/ui/animated-list";
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import {
  Calendar,
  Filter,
  Download,
  RefreshCw,
  Droplet,
  Droplets,
  Loader2,
  ChevronDown,
  BarChart3,
  Waves,
  Gauge,
} from "lucide-react";
import * as api from "@/lib/api";
import { toast } from "sonner";
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';

// Gateway definitions
const GATEWAYS = [
  { id: '9YA123F0TFZ69A7T', name: 'Mucheke District', channels: ['I1', 'I2', 'I3'] },
  { id: 'AZ805X1845U5C7DL', name: 'Rujeko District', channels: ['I1', 'I2'] },
];

// Custom names storage keys (same as RadarMonitor)
const GATEWAY_NAMES_KEY = 'hydrocloud_gateway_names';
const SENSOR_NAMES_KEY = 'hydrocloud_sensor_names';
const SENSOR_SETTINGS_KEY = 'hydrocloud_sensor_settings';

type CustomNames = Record<string, string>;

// Sensor settings per tank (from RadarMonitor)
interface TankSettings {
  tankHeight: number;
  tankRadius: number;
  invertLevelAlarm: number;
  fullSupplyAlarm: number;
}

type AllSensorSettings = Record<string, TankSettings>;

const DEFAULT_TANK_SETTINGS: TankSettings = {
  tankHeight: 10,
  tankRadius: 2.5,
  invertLevelAlarm: 1.0,
  fullSupplyAlarm: 8.0,
};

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

// Load sensor settings from localStorage
function loadSensorSettings(): AllSensorSettings {
  try {
    const stored = localStorage.getItem(SENSOR_SETTINGS_KEY);
    return stored ? JSON.parse(stored) : {};
  } catch { return {}; }
}

function channelToSensorId(channel: string): string {
  const ch = (channel || '').trim().toLowerCase();
  // Calibrated readings usually use I1/I2/I3. Some code paths use AI1/AI2/AI3.
  const match = ch.match(/^(?:ai|i)(\d+)$/);
  if (match?.[1]) return `ai${match[1]}`;
  return ch;
}

// Get settings for a specific sensor, with fallback to defaults
function getSensorSettings(gatewayId: string, channel: string, allSettings: AllSensorSettings): TankSettings {
  const sensorId = channelToSensorId(channel);
  const key = `${gatewayId}_${sensorId}`;
  return allSettings[key] || DEFAULT_TANK_SETTINGS;
}

// Convert mA to distance (same as LiveFeed)
function mAToDistance(mA: number | null, tankHeight: number): number | null {
  if (mA === null || mA === undefined) return null;
  const clampedMA = Math.max(4, Math.min(20, mA));
  const distance = ((clampedMA - 4) / 16) * tankHeight;
  return Math.round(distance * 100) / 100;
}

// Calculate water level: Level = Tank Height - Distance (same as LiveFeed)
function calculateWaterLevel(mA: number | null, tankHeight: number): number | null {
  const distance = mAToDistance(mA, tankHeight);
  if (distance === null) return null;
  const level = tankHeight - distance;
  return Math.max(0, Math.round(level * 100) / 100);
}

// Get gateway name (custom or default)
function getGatewayName(gatewayId: string, customNames: CustomNames): string {
  if (customNames[gatewayId]) return customNames[gatewayId];
  const gateway = GATEWAYS.find(g => g.id === gatewayId);
  return gateway?.name || gatewayId;
}

// Get sensor name (custom or default) - key format: "gatewayId_aiX"
function getSensorName(gatewayId: string, channel: string, customNames: CustomNames): string {
  const sensorId = channelToSensorId(channel);
  const key = `${gatewayId}_${sensorId}`;
  const custom = (customNames[key] || '').trim();
  if (custom) return custom;
  const defaults: Record<string, string> = { ai1: 'Tank 1', ai2: 'Tank 2', ai3: 'Tank 3' };
  return defaults[sensorId] || `Tank ${channel}`;
}

// Time span options
const TIME_SPANS = [
  { label: 'Last Hour', value: 'hour', hours: 1 },
  { label: 'Last 6 Hours', value: '6hours', hours: 6 },
  { label: 'Last 24 Hours', value: '24hours', hours: 24 },
  { label: 'Last 7 Days', value: '7days', hours: 24 * 7 },
  { label: 'Last 30 Days', value: '30days', hours: 24 * 30 },
];

// Color palette for different channels - system ocean blue colors
const COLORS = [
  '#3d4468', // Primary color - first radar (system primary)
  '#6c7293', // Secondary color - second radar (system secondary)
  '#0EA5E9', // Sky blue - third radar
  '#10B981', // Emerald - fourth radar
  '#8B5CF6', // Violet - fifth radar
];

// Darker stroke colors for better visibility
const STROKE_COLORS = [
  '#004B73', // Darker ocean blue
  '#006666', // Darker cyan
  '#0284C7', // Darker sky blue
  '#059669', // Darker emerald
  '#7C3AED', // Darker violet
];

// Modern bar chart colors (vibrant like the infographic)
const BAR_COLORS = [
  '#06B6D4', // Cyan
  '#84CC16', // Lime green
  '#3B82F6', // Blue
  '#8B5CF6', // Purple
  '#F97316', // Orange
  '#EF4444', // Red
  '#EC4899', // Pink
  '#10B981', // Emerald
];

export default function DataHistory() {
  const [, setLocation] = useLocation();
  const { isAuthenticated, isLoading: authLoading } = useAuth();

  // Filter state
  const [selectedGateway, setSelectedGateway] = useState<string>('all');
  const [selectedChannel, setSelectedChannel] = useState<string>('all');
  const [timeSpan, setTimeSpan] = useState<string>('24hours');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [filtersExpanded, setFiltersExpanded] = useState(false);

  // Data state
  const [readings, setReadings] = useState<api.CalibratedReading[]>([]);
  const [loading, setLoading] = useState(false);

  // Load custom names and settings
  const [gatewayNames, setGatewayNames] = useState<CustomNames>({});
  const [sensorNames, setSensorNames] = useState<CustomNames>({});
  const [sensorSettings, setSensorSettings] = useState<AllSensorSettings>({});

  useEffect(() => {
    const gNames = loadGatewayNames();
    const sNames = loadSensorNames();
    const sSettings = loadSensorSettings();

    console.log('Loaded settings:', sSettings);

    setGatewayNames(gNames);
    setSensorNames(sNames);
    setSensorSettings(sSettings);
  }, []);

  // Prefer DB-saved names/settings so labels stay consistent across devices and after restarts.
  useEffect(() => {
    const loadNamesFromDb = async () => {
      try {
        const settings = await api.getUserSettings();
        const dbGatewayNames = settings?.gateway_names || {};
        const dbSensorNames = settings?.sensor_names || {};
        const dbSensorSettings = settings?.sensor_settings || {};

        setGatewayNames(prev => ({ ...prev, ...dbGatewayNames }));
        setSensorNames(prev => ({ ...prev, ...dbSensorNames }));
        setSensorSettings(prev => ({ ...prev, ...dbSensorSettings }));

        // Keep localStorage in sync for pages that only read from it.
        if (dbGatewayNames && Object.keys(dbGatewayNames).length > 0) {
          localStorage.setItem(GATEWAY_NAMES_KEY, JSON.stringify({ ...loadGatewayNames(), ...dbGatewayNames }));
        }
        if (dbSensorNames && Object.keys(dbSensorNames).length > 0) {
          localStorage.setItem(SENSOR_NAMES_KEY, JSON.stringify({ ...loadSensorNames(), ...dbSensorNames }));
        }
        if (dbSensorSettings && Object.keys(dbSensorSettings).length > 0) {
          localStorage.setItem(SENSOR_SETTINGS_KEY, JSON.stringify({ ...loadSensorSettings(), ...dbSensorSettings }));
        }
      } catch {
        // ignore; localStorage fallback still works
      }
    };

    if (!authLoading && isAuthenticated) {
      loadNamesFromDb();
    }
  }, [authLoading, isAuthenticated]);

  // Auth check
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      setLocation("/");
    }
  }, [isAuthenticated, authLoading, setLocation]);

  // Fetch data
  const fetchData = async () => {
    setLoading(true);
    try {
      let start_date = '';
      let end_date = '';

      // Use custom dates if provided, otherwise use time span
      if (startDate && endDate) {
        start_date = startDate;
        end_date = endDate;
      } else {
        const span = TIME_SPANS.find(s => s.value === timeSpan);
        if (span && span.hours > 0) {
          const now = new Date();
          end_date = now.toISOString();
          const past = new Date(now.getTime() - span.hours * 60 * 60 * 1000);
          start_date = past.toISOString();
        }
      }

      const data = await api.getCalibratedReadings({
        gateway_id: selectedGateway === 'all' ? undefined : selectedGateway,
        channel: selectedChannel === 'all' ? undefined : selectedChannel,
        start_date,
        end_date,
        page_size: 1000,
      });

      console.log('Fetched calibrated readings:', data.length);
      console.log('Unique gateways:', Array.from(new Set(data.map(r => r.gateway_id))));
      console.log('Unique channels per gateway:',
        data.reduce((acc, r) => {
          const key = `${r.gateway_id}_${r.channel}`;
          acc[key] = (acc[key] || 0) + 1;
          return acc;
        }, {} as Record<string, number>)
      );

      setReadings(data);
    } catch (error: any) {
      toast.error('Failed to fetch history data');
      console.error('History fetch error:', error);
    } finally {
      setLoading(false);
    }
  };

  // Initial fetch
  useEffect(() => {
    if (isAuthenticated) {
      fetchData();
    }
  }, [isAuthenticated]);

  // Transform data for charts
  const chartData = useMemo(() => {
    if (!readings || !Array.isArray(readings) || readings.length === 0) {
      return [];
    }

    // Group by timestamp and channel
    const grouped = new Map<string, any>();

    readings.forEach(reading => {
      if (!reading || !reading.timestamp) return;

      // Format timestamp for display
      const date = new Date(reading.timestamp);
      const timeKey = date.toISOString();
      const displayTime = date.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

      if (!grouped.has(timeKey)) {
        grouped.set(timeKey, {
          timestamp: timeKey,
          displayTime,
          time: date.getTime(),
        });
      }

      const point = grouped.get(timeKey);
      const channelKey = `${reading.gateway_id}_${reading.channel}`;

      // Use pre-calculated water level from calibrated readings
      const waterLevel = reading.level_meters;

      // Debug logging for first reading
      if (Object.keys(grouped).length === 1 && Object.keys(point).length === 2) {
        console.log('Calibrated reading:', {
          gateway: reading.gateway_id,
          channel: reading.channel,
          sensorName: reading.sensor_name,
          level: reading.level_meters,
          volume: reading.volume_liters,
          tankHeight: reading.tank_height,
          tankRadius: reading.tank_radius
        });
      }

      point[channelKey] = waterLevel !== null ? waterLevel : 0;
      point[`${channelKey}_volume`] = reading.volume_liters || 0;
    });

    // Sort by time and return array
    return Array.from(grouped.values())
      .sort((a, b) => a.time - b.time)
      .map(({ time, ...rest }) => rest);
  }, [readings]);

  // Get unique channel combinations for legend
  const channelCombos = useMemo(() => {
    const combos = new Set<string>();
    readings.forEach(r => {
      combos.add(`${r.gateway_id}_${r.channel}`);
    });
    return Array.from(combos).sort().map((combo, idx) => {
      const [gateway_id, channel] = combo.split('_');
      const gatewayLabel = getGatewayName(gateway_id, gatewayNames);
      const sensorLabel = getSensorName(gateway_id, channel, sensorNames);
      return {
        key: combo,
        gateway_id,
        channel,
        label: `${gatewayLabel} - ${sensorLabel}`,
        color: COLORS[idx % COLORS.length],
      };
    });
  }, [readings, gatewayNames, sensorNames]);

  // Prepare bar chart data - latest reading per sensor
  const sensorBarData = useMemo(() => {
    if (!readings || readings.length === 0) return [];

    // Get latest reading per sensor
    const latestPerSensor = new Map<string, api.CalibratedReading>();
    readings.forEach(r => {
      const key = `${r.gateway_id}_${r.channel}`;
      if (!latestPerSensor.has(key) || new Date(r.timestamp) > new Date(latestPerSensor.get(key)!.timestamp)) {
        latestPerSensor.set(key, r);
      }
    });

    return Array.from(latestPerSensor.values()).map((r, idx) => {
      const gatewayLabel = getGatewayName(r.gateway_id, gatewayNames);
      const sensorLabel = getSensorName(r.gateway_id, r.channel, sensorNames);
      return {
        name: `${gatewayLabel} - ${sensorLabel}`,
        shortName: sensorLabel,
      gateway: r.gateway_id.slice(-2).toUpperCase(),
      level: parseFloat(r.level_meters.toFixed(2)),
      volume: Math.round(r.volume_liters),
      color: BAR_COLORS[idx % BAR_COLORS.length],
      timestamp: new Date(r.timestamp).toLocaleTimeString(),
      };
    });
  }, [readings, gatewayNames, sensorNames]);

  // ECharts options for Water Level infographic bar chart
  const levelChartOption: EChartsOption = useMemo(() => ({
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: 'rgba(15, 23, 42, 0.95)',
      borderColor: '#334155',
      borderRadius: 12,
      padding: [12, 16],
      textStyle: { color: '#F8FAFC' },
      formatter: (params: any) => {
        const data = params[0];
        return `<div style="font-weight:600">${data.name}</div>
                <div style="color:#06B6D4;font-size:18px;margin-top:4px">${data.value.toFixed(2)} m</div>`;
      }
    },
    grid: {
      left: 60,
      right: 40,
      top: 40,
      bottom: 60,
      containLabel: false
    },
    xAxis: {
      type: 'category',
      data: sensorBarData.map(s => s.name),
      axisLine: { lineStyle: { color: '#475569' } },
      axisTick: { show: false },
      axisLabel: {
        color: '#94A3B8',
        fontSize: 12,
        fontWeight: 500,
        rotate: 0
      }
    },
    yAxis: {
      type: 'value',
      name: 'Water Level (m)',
      nameLocation: 'middle',
      nameGap: 45,
      nameTextStyle: { color: '#94A3B8', fontSize: 12 },
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { lineStyle: { color: '#334155', type: 'dashed' } },
      axisLabel: { color: '#94A3B8', fontSize: 11 }
    },
    series: [{
      type: 'bar',
      data: sensorBarData.map((s, i) => ({
        value: s.level,
        itemStyle: {
          color: {
            type: 'linear',
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: s.color },
              { offset: 1, color: `${s.color}99` }
            ]
          },
          borderRadius: [8, 8, 0, 0],
          shadowColor: 'rgba(0, 0, 0, 0.3)',
          shadowBlur: 10,
          shadowOffsetY: 5
        }
      })),
      barWidth: '50%',
      label: {
        show: true,
        position: 'top',
        color: '#F8FAFC',
        fontSize: 14,
        fontWeight: 600,
        formatter: '{c} m'
      }
    }]
  }), [sensorBarData]);

  // ECharts options for Volume infographic bar chart
  const volumeChartOption: EChartsOption = useMemo(() => ({
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: 'rgba(15, 23, 42, 0.95)',
      borderColor: '#334155',
      borderRadius: 12,
      padding: [12, 16],
      textStyle: { color: '#F8FAFC' },
      formatter: (params: any) => {
        const data = params[0];
        return `<div style="font-weight:600">${data.name}</div>
                <div style="color:#10B981;font-size:18px;margin-top:4px">${data.value.toLocaleString()} L</div>`;
      }
    },
    grid: {
      left: 80,
      right: 40,
      top: 40,
      bottom: 60,
      containLabel: false
    },
    xAxis: {
      type: 'category',
      data: sensorBarData.map(s => s.name),
      axisLine: { lineStyle: { color: '#475569' } },
      axisTick: { show: false },
      axisLabel: {
        color: '#94A3B8',
        fontSize: 12,
        fontWeight: 500,
        rotate: 0
      }
    },
    yAxis: {
      type: 'value',
      name: 'Volume (L)',
      nameLocation: 'middle',
      nameGap: 55,
      nameTextStyle: { color: '#94A3B8', fontSize: 12 },
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { lineStyle: { color: '#334155', type: 'dashed' } },
      axisLabel: {
        color: '#94A3B8',
        fontSize: 11,
        formatter: (val: number) => (val >= 1000 ? `${(val / 1000).toFixed(0)}k` : String(val))
      }
    },
    series: [{
      type: 'bar',
      data: sensorBarData.map((s, i) => ({
        value: s.volume,
        itemStyle: {
          color: {
            type: 'linear',
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: s.color },
              { offset: 1, color: `${s.color}99` }
            ]
          },
          borderRadius: [8, 8, 0, 0],
          shadowColor: 'rgba(0, 0, 0, 0.3)',
          shadowBlur: 10,
          shadowOffsetY: 5
        }
      })),
      barWidth: '50%',
      label: {
        show: true,
        position: 'top',
        color: '#F8FAFC',
        fontSize: 12,
        fontWeight: 600,
        formatter: (params: any) => `${(params.value / 1000).toFixed(1)}k`
      }
    }]
  }), [sensorBarData]);

  // Get available channels for selected gateway
  const availableChannels = useMemo(() => {
    if (selectedGateway === 'all') {
      return ['I1', 'I2', 'I3'];
    }
    const gateway = GATEWAYS.find(g => g.id === selectedGateway);
    return gateway?.channels || [];
  }, [selectedGateway]);

  // Export to CSV
  const exportToCSV = () => {
    if (readings.length === 0) {
      toast.error('No data to export');
      return;
    }

    const headers = ['Timestamp', 'District ID', 'Sensor Name', 'Channel', 'Water Level (m)', 'Volume (L)', 'Tank Height (m)', 'Tank Radius (m)'];
    const rows = readings.map(r => [
      r.timestamp,
      r.gateway_id,
      getSensorName(r.gateway_id, r.channel, sensorNames),
      r.channel,
      r.level_meters.toFixed(2),
      r.volume_liters.toFixed(2),
      r.tank_height.toFixed(2),
      r.tank_radius.toFixed(2),
    ]);

    const csv = [headers, ...rows].map(row => row.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `water-levels-${new Date().toISOString()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Data exported successfully');
  };

  if (authLoading || !isAuthenticated) {
    return null;
  }

  return (
    <Layout title="Data History">
      <div className="max-w-[1400px] mx-auto px-6 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-ocean-deep mb-2">Data History</h1>
          <p className="text-[#6c7293]">View and analyze historical water level data</p>
        </div>

        <AnimatedList>
          {/* Filters Section */}
          <div className="rounded-2xl neu-card mb-6 overflow-hidden">
            {/* Filter Header - Always Visible */}
            <button
              onClick={() => setFiltersExpanded(!filtersExpanded)}
              className="w-full p-6 flex items-center justify-between hover:bg-[#e0e5ec]/50 transition-all group"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl neu-raised bg-gradient-to-br from-[#3d4468] to-[#6c7293] flex items-center justify-center">
                  <Filter className="w-5 h-5 text-[#FFFDF7]" />
                </div>
                <div className="text-left">
                  <h2 className="text-xl font-bold text-ocean-deep">Filters</h2>
                  <p className="text-xs text-[#9499b7]">
                    {filtersExpanded ? 'Click to hide filter options' : 'Click to show filter options'}
                  </p>
                </div>
              </div>
              <div className={`flex items-center gap-2 transition-transform duration-300 ${filtersExpanded ? 'rotate-180' : ''}`}>
                <ChevronDown className="w-6 h-6 text-[#9499b7]/70 group-hover:text-[#3d4468]" />
              </div>
            </button>

            {/* Filter Content - Collapsible */}
            <div className={`transition-all duration-300 ease-in-out ${
              filtersExpanded ? 'max-h-[2000px] opacity-100' : 'max-h-0 opacity-0'
            } overflow-hidden`}>
              <div className="px-8 pb-8 space-y-6">
                <div className="pt-6 grid md:grid-cols-2 gap-6">
                  {/* District Filter */}
                  <div className="space-y-3">
                    <label className="flex items-center gap-2 text-sm font-semibold text-[#6c7293]">
                      <div className="w-2 h-2 rounded-full bg-[#3d4468]"></div>
                      District
                    </label>
                    <select
                      value={selectedGateway}
                      onChange={(e) => {
                        setSelectedGateway(e.target.value);
                        setSelectedChannel('all');
                      }}
                      className="w-full px-4 py-3 rounded-xl neu-input text-ocean-deep font-medium transition-all focus:ring-2 focus:ring-[#3d4468]/20"
                    >
                      <option value="all">All Districts</option>
                      {GATEWAYS.map(gw => (
                        <option key={gw.id} value={gw.id}>
                          {getGatewayName(gw.id, gatewayNames)}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Channel/Sensor Filter */}
                  <div className="space-y-3">
                    <label className="flex items-center gap-2 text-sm font-semibold text-[#6c7293]">
                      <div className="w-2 h-2 rounded-full bg-[#6c7293]"></div>
                      Sensor
                    </label>
                    <select
                      value={selectedChannel}
                      onChange={(e) => setSelectedChannel(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl neu-input text-ocean-deep font-medium transition-all focus:ring-2 focus:ring-[#3d4468]/20"
                    >
                      <option value="all">All Sensors</option>
                      {availableChannels.map(ch => (
                        <option key={ch} value={ch}>
                          {selectedGateway !== 'all'
                            ? getSensorName(selectedGateway, ch, sensorNames)
                            : ch}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Time Range Selection */}
                <div className="space-y-3">
                  <label className="flex items-center gap-2 text-sm font-semibold text-[#6c7293]">
                    <div className="w-2 h-2 rounded-full bg-amber-500"></div>
                    Quick Time Range
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                    {TIME_SPANS.map(ts => (
                      <button
                        key={ts.value}
                        onClick={() => {
                          setTimeSpan(ts.value);
                          setStartDate('');
                          setEndDate('');
                        }}
                        className={`px-4 py-3 rounded-xl font-semibold transition-all hover:scale-[1.02] ${timeSpan === ts.value && !startDate && !endDate
                          ? 'neu-pressed text-[#3d4468]'
                          : 'neu-card text-[#6c7293] hover:text-[#6c7293]'
                          }`}
                      >
                        {ts.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Custom Date Range */}
                <div className="grid md:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <label className="flex items-center gap-2 text-sm font-semibold text-[#6c7293]">
                      <div className="w-2 h-2 rounded-full bg-[#9499b7]"></div>
                      From Date
                    </label>
                    <input
                      type="datetime-local"
                      value={startDate ? new Date(startDate).toISOString().slice(0, 16) : ''}
                      onChange={(e) => setStartDate(e.target.value ? new Date(e.target.value).toISOString() : '')}
                      className="w-full px-4 py-3 rounded-xl neu-input text-ocean-deep font-medium transition-all focus:ring-2 focus:ring-[#3d4468]/20"
                      placeholder="dd/mm/yyyy --:--"
                    />
                  </div>
                  <div className="space-y-3">
                    <label className="flex items-center gap-2 text-sm font-semibold text-[#6c7293]">
                      <div className="w-2 h-2 rounded-full bg-[#9499b7]"></div>
                      To Date
                    </label>
                    <input
                      type="datetime-local"
                      value={endDate ? new Date(endDate).toISOString().slice(0, 16) : ''}
                      onChange={(e) => setEndDate(e.target.value ? new Date(e.target.value).toISOString() : '')}
                      className="w-full px-4 py-3 rounded-xl neu-input text-ocean-deep font-medium transition-all focus:ring-2 focus:ring-[#3d4468]/20"
                      placeholder="dd/mm/yyyy --:--"
                    />
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <button
                    onClick={fetchData}
                    disabled={loading}
                    className="flex-1 flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl neu-btn text-[#3d4468] font-bold hover:scale-[1.02] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {loading ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-5 h-5" />
                    )}
                    {loading ? 'Loading...' : 'Apply Filters'}
                  </button>

                  <button
                    onClick={exportToCSV}
                    disabled={readings.length === 0}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl neu-btn text-[#3d4468] font-bold hover:scale-[1.02] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Download className="w-5 h-5" />
                    Export CSV
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Stats Cards */}
          <div className="grid md:grid-cols-3 gap-4 mb-6">
            <div className="rounded-xl neu-card p-5">
              <div className="flex items-center gap-3 mb-2">
                <Droplet className="w-5 h-5 text-ocean-blue" />
                <span className="text-[#6c7293] text-sm font-medium">Total Readings</span>
              </div>
              <p className="text-2xl font-bold text-ocean-deep">{readings.length}</p>
            </div>

            <div className="rounded-xl neu-card p-5">
              <div className="flex items-center gap-3 mb-2">
                <Calendar className="w-5 h-5 text-[#6c7293]" />
                <span className="text-[#6c7293] text-sm font-medium">Active Sensors</span>
              </div>
              <p className="text-2xl font-bold text-ocean-deep">{channelCombos.length}</p>
            </div>

            <div className="rounded-xl neu-card p-5">
              <div className="flex items-center gap-3 mb-2">
                <RefreshCw className="w-5 h-5 text-[#9499b7]" />
                <span className="text-[#6c7293] text-sm font-medium">Last Updated</span>
              </div>
              <p className="text-lg font-bold text-ocean-deep">
                {readings.length > 0
                  ? new Date(readings[readings.length - 1].timestamp).toLocaleTimeString()
                  : 'No data'}
              </p>
            </div>
          </div>

          {/* Water Level Chart */}
          <div className="rounded-2xl neu-card p-6">
            <div className="flex items-center gap-3 mb-6">
              <Droplet className="w-6 h-6 text-ocean-blue" />
              <h2 className="text-xl font-semibold text-ocean-deep">
                Water Level Trends
              </h2>
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="w-8 h-8 animate-spin text-ocean-blue" />
              </div>
            ) : chartData.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-[#9499b7]/70">
                <Droplet className="w-16 h-16 mb-4 opacity-50" />
                <p className="text-lg">No data available for the selected filters</p>
                <p className="text-sm">Try adjusting your filters or time range</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={400}>
                <AreaChart data={chartData}>
                  <defs>
                    {channelCombos.map((combo, idx) => (
                      <linearGradient key={combo.key} id={`gradient-${combo.key}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={combo.color} stopOpacity={0.4} />
                        <stop offset="95%" stopColor={combo.color} stopOpacity={0.05} />
                      </linearGradient>
                    ))}
                  </defs>
                  <CartesianGrid strokeDasharray="2 4" stroke="#CBD5E1" vertical={true} verticalCoordinatesGenerator={(props) => props.width ? Array.from({ length: 10 }, (_, i) => (i + 1) * (props.width / 10)) : []} />
                  <XAxis
                    dataKey="displayTime"
                    stroke="#6B7280"
                    style={{ fontSize: '12px' }}
                  />
                  <YAxis
                    stroke="#6B7280"
                    style={{ fontSize: '12px' }}
                    label={{
                      value: 'Water Level (meters)',
                      angle: -90,
                      position: 'insideLeft',
                      style: { fill: '#374151' },
                    }}
                  />
                  <Tooltip
                    cursor={{ stroke: '#374151', strokeWidth: 1, strokeDasharray: '3 3' }}
                    contentStyle={{
                      backgroundColor: '#fff',
                      border: '1px solid #E5E7EB',
                      borderRadius: '12px',
                      padding: '12px',
                    }}
                  />
                  <Legend />
                  {channelCombos.map((combo, idx) => (
                    <Area
                      key={combo.key}
                      type="monotone"
                      dataKey={combo.key}
                      name={combo.label}
                      stroke={STROKE_COLORS[idx % STROKE_COLORS.length]}
                      strokeWidth={3}
                      dot={{ r: 2 }}
                      activeDot={{ r: 6, stroke: '#ffffff', strokeWidth: 2 }}
                      fill={`url(#gradient-${combo.key})`}
                      fillOpacity={1}
                    />
                  ))}
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Volume Chart */}
          <div className="rounded-2xl neu-card p-6 mt-6">
            <div className="flex items-center gap-3 mb-6">
              <Droplets className="w-6 h-6 text-[#6c7293]" />
              <h2 className="text-xl font-semibold text-ocean-deep">
                Volume Trends
              </h2>
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="w-8 h-8 animate-spin text-[#6c7293]" />
              </div>
            ) : chartData.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-[#9499b7]/70">
                <Droplets className="w-16 h-16 mb-4 opacity-50" />
                <p className="text-lg">No data available for the selected filters</p>
                <p className="text-sm">Try adjusting your filters or time range</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={400}>
                <AreaChart data={chartData}>
                  <defs>
                    {channelCombos.map((combo, idx) => (
                      <linearGradient key={`${combo.key}-volume`} id={`gradient-${combo.key}-volume`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={combo.color} stopOpacity={0.4} />
                        <stop offset="95%" stopColor={combo.color} stopOpacity={0.05} />
                      </linearGradient>
                    ))}
                  </defs>
                  <CartesianGrid strokeDasharray="2 4" stroke="#CBD5E1" vertical={true} verticalCoordinatesGenerator={(props) => props.width ? Array.from({ length: 10 }, (_, i) => (i + 1) * (props.width / 10)) : []} />
                  <XAxis
                    dataKey="displayTime"
                    stroke="#6B7280"
                    style={{ fontSize: '12px' }}
                  />
                  <YAxis
                    stroke="#6B7280"
                    style={{ fontSize: '12px' }}
                    label={{
                      value: 'Volume (liters)',
                      angle: -90,
                      position: 'insideLeft',
                      style: { fill: '#374151' },
                    }}
                  />
                  <Tooltip
                    cursor={{ stroke: '#374151', strokeWidth: 1, strokeDasharray: '3 3' }}
                    contentStyle={{
                      backgroundColor: '#fff',
                      border: '1px solid #E5E7EB',
                      borderRadius: '12px',
                      padding: '12px',
                    }}
                  />
                  <Legend />
                  {channelCombos.map((combo, idx) => (
                    <Area
                      key={combo.key}
                      type="monotone"
                      dataKey={`${combo.key}_volume`}
                      name={`${combo.label} (Volume)`}
                      stroke={STROKE_COLORS[idx % STROKE_COLORS.length]}
                      strokeWidth={3}
                      dot={{ r: 2 }}
                      activeDot={{ r: 6, stroke: '#ffffff', strokeWidth: 2 }}
                      fill={`url(#gradient-${combo.key}-volume)`}
                      fillOpacity={1}
                    />
                  ))}
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* ECharts Infographic Bar Charts */}
          {sensorBarData.length > 0 && (
            <div className="grid md:grid-cols-2 gap-6 mt-6">
              {/* Water Level Bar Chart */}
              <div className="rounded-2xl overflow-hidden" style={{ background: 'linear-gradient(180deg, #1E293B 0%, #0F172A 100%)' }}>
                <div className="p-6">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="p-2 rounded-lg neu-raised">
                      <Gauge className="w-6 h-6 text-[#FFFDF7]/80" />
                    </div>
                    <div>
                      <h2 className="text-xl font-bold text-[#FFFDF7]">Water Level by Sensor</h2>
                      <p className="text-slate-400 text-sm">Current water level (meters)</p>
                    </div>
                  </div>
                  <ReactECharts
                    option={levelChartOption}
                    style={{ height: 320, width: '100%' }}
                    opts={{ renderer: 'svg' }}
                  />
                  {/* Legend */}
                  <div className="flex flex-wrap gap-3 mt-4 justify-center">
                    {sensorBarData.map((sensor, idx) => (
                      <div key={idx} className="flex items-center gap-2 px-3 py-1.5 rounded-full" style={{ backgroundColor: `${sensor.color}20` }}>
                        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: sensor.color }} />
                        <span className="text-xs text-slate-300">{sensor.name}</span>
                        <span className="text-xs font-semibold text-[#FFFDF7]">{sensor.level}m</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Volume Bar Chart */}
              <div className="rounded-2xl overflow-hidden" style={{ background: 'linear-gradient(180deg, #1E293B 0%, #0F172A 100%)' }}>
                <div className="p-6">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="p-2 rounded-lg bg-white/10">
                      <Waves className="w-6 h-6 text-[#FFFDF7]/80" />
                    </div>
                    <div>
                      <h2 className="text-xl font-bold text-[#FFFDF7]">Volume by Sensor</h2>
                      <p className="text-slate-400 text-sm">Current volume (liters)</p>
                    </div>
                  </div>
                  <ReactECharts
                    option={volumeChartOption}
                    style={{ height: 320, width: '100%' }}
                    opts={{ renderer: 'svg' }}
                  />
                  {/* Legend */}
                  <div className="flex flex-wrap gap-3 mt-4 justify-center">
                    {sensorBarData.map((sensor, idx) => (
                      <div key={idx} className="flex items-center gap-2 px-3 py-1.5 rounded-full" style={{ backgroundColor: `${sensor.color}20` }}>
                        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: sensor.color }} />
                        <span className="text-xs text-slate-300">{sensor.name}</span>
                        <span className="text-xs font-semibold text-[#FFFDF7]">{sensor.volume.toLocaleString()}L</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}


        </AnimatedList>
      </div>
    </Layout>
  );
}
