/**
 * ProjectDataReport Page - Executive and Operations Reports
 * Generates Excel and PDF reports with summary figures and detailed data
 */

import { useEffect, useState, useMemo, useCallback } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import Layout from "@/components/Layout";
import {
  FileText,
  Download,
  Calendar,
  Filter,
  Loader2,
  FileSpreadsheet,
  FileBarChart,
  TrendingUp,
  Droplets,
  AlertCircle,
  CheckCircle,
} from "lucide-react";
import { toast } from "sonner";
import { AnimatedList } from "@/components/ui/animated-list";
import * as api from "@/lib/api";
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const APP_NAME = 'Chirongo Cloud';

function litersToMegalitres(liters: number): number {
  if (!Number.isFinite(liters)) return 0;
  return liters / 1_000_000;
}

function safeNumber(n: unknown, fallback = 0): number {
  const v = typeof n === 'number' ? n : Number(n);
  return Number.isFinite(v) ? v : fallback;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

type ChartPoint = { t: string; v: number };

function renderLineChartPng(opts: {
  title: string;
  points: ChartPoint[];
  valueSuffix?: string;
}): string | null {
  try {
    const width = 1000;
    const height = 360;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    // Title
    ctx.fillStyle = '#3d4468';
    ctx.font = 'bold 20px Arial';
    ctx.fillText(opts.title, 20, 30);

    const left = 60;
    const right = 20;
    const top = 55;
    const bottom = 55;
    const plotW = width - left - right;
    const plotH = height - top - bottom;

    const pts = (opts.points || []).filter(p => Number.isFinite(p.v));
    if (pts.length < 2) {
      ctx.fillStyle = '#6b7280';
      ctx.font = '14px Arial';
      ctx.fillText('Not enough data to draw chart', 20, top + 30);
      return canvas.toDataURL('image/png');
    }

    const values = pts.map(p => p.v);
    const minV = Math.min(...values);
    const maxV = Math.max(...values);
    const pad = (maxV - minV) * 0.08 || 1;
    const yMin = minV - pad;
    const yMax = maxV + pad;

    const xToPx = (i: number) => left + (i / (pts.length - 1)) * plotW;
    const yToPx = (v: number) => top + (1 - (v - yMin) / (yMax - yMin || 1)) * plotH;

    // Grid + axes
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = top + (i / 4) * plotH;
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(left + plotW, y);
      ctx.stroke();
    }

    ctx.strokeStyle = '#94a3b8';
    ctx.beginPath();
    ctx.moveTo(left, top);
    ctx.lineTo(left, top + plotH);
    ctx.lineTo(left + plotW, top + plotH);
    ctx.stroke();

    // Y labels
    ctx.fillStyle = '#374151';
    ctx.font = '12px Arial';
    for (let i = 0; i <= 4; i++) {
      const v = yMax - (i / 4) * (yMax - yMin);
      const y = top + (i / 4) * plotH;
      const label = `${v.toFixed(2)}${opts.valueSuffix || ''}`;
      ctx.fillText(label, 10, y + 4);
    }

    // X labels (start, middle, end)
    const labelIdx = [0, Math.floor((pts.length - 1) / 2), pts.length - 1];
    ctx.fillStyle = '#374151';
    ctx.font = '12px Arial';
    for (const idx of labelIdx) {
      const x = xToPx(idx);
      const t = pts[idx]?.t || '';
      const txt = t.length > 18 ? `${t.slice(0, 18)}…` : t;
      ctx.fillText(txt, clamp(x - 40, left, left + plotW - 80), top + plotH + 22);
    }

    // Line
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = xToPx(i);
      const y = yToPx(p.v);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Points
    ctx.fillStyle = '#1d4ed8';
    for (let i = 0; i < pts.length; i += Math.ceil(pts.length / 12)) {
      const x = xToPx(i);
      const y = yToPx(pts[i].v);
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

function renderBarChartPng(opts: {
  title: string;
  labels: string[];
  values: number[];
  valueSuffix?: string;
}): string | null {
  try {
    const width = 1000;
    const height = 360;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#3d4468';
    ctx.font = 'bold 20px Arial';
    ctx.fillText(opts.title, 20, 30);

    const left = 60;
    const right = 20;
    const top = 55;
    // Extra space for readable labels
    const bottom = 95;
    const plotW = width - left - right;
    const plotH = height - top - bottom;

    const wrapLabel = (label: string) => {
      const cleaned = label.replace(/\s+/g, ' ').trim();
      if (cleaned.length <= 14) return [cleaned];
      const mid = Math.floor(cleaned.length / 2);
      const splitAt = cleaned.lastIndexOf(' ', mid) > 0 ? cleaned.lastIndexOf(' ', mid) : mid;
      const a = cleaned.slice(0, splitAt).trim();
      const b = cleaned.slice(splitAt).trim();
      const line1 = a.length > 16 ? `${a.slice(0, 16)}…` : a;
      const line2 = b.length > 16 ? `${b.slice(0, 16)}…` : b;
      return [line1, line2].filter(Boolean);
    };

    const pairs = opts.labels
      .map((label, i) => ({ label, value: safeNumber(opts.values[i], 0) }))
      .filter(p => Number.isFinite(p.value));

    if (pairs.length === 0) {
      ctx.fillStyle = '#6b7280';
      ctx.font = '14px Arial';
      ctx.fillText('No data to draw chart', 20, top + 30);
      return canvas.toDataURL('image/png');
    }

    const maxV = Math.max(...pairs.map(p => p.value), 1);

    // Axes
    ctx.strokeStyle = '#94a3b8';
    ctx.beginPath();
    ctx.moveTo(left, top);
    ctx.lineTo(left, top + plotH);
    ctx.lineTo(left + plotW, top + plotH);
    ctx.stroke();

    const barGap = 12;
    const barW = (plotW - barGap * (pairs.length - 1)) / pairs.length;

    // 3D-style extrusion (simple fake 3D)
    const depthX = 10;
    const depthY = 6;

    pairs.forEach((p, i) => {
      const h = (p.value / maxV) * plotH;
      const x = left + i * (barW + barGap);
      const y = top + (plotH - h);
      // Front face
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(x, y, barW, h);

      // Right face
      ctx.fillStyle = '#16a34a';
      ctx.beginPath();
      ctx.moveTo(x + barW, y);
      ctx.lineTo(x + barW + depthX, y - depthY);
      ctx.lineTo(x + barW + depthX, y - depthY + h);
      ctx.lineTo(x + barW, y + h);
      ctx.closePath();
      ctx.fill();

      // Top face
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + depthX, y - depthY);
      ctx.lineTo(x + barW + depthX, y - depthY);
      ctx.lineTo(x + barW, y);
      ctx.closePath();
      ctx.fill();

      // Label (wrapped, no rotation for visibility)
      ctx.fillStyle = '#374151';
      ctx.font = '12px Arial';
      ctx.textAlign = 'center';
      const lines = wrapLabel(p.label);
      lines.forEach((line, idx) => {
        ctx.fillText(line, x + barW / 2 + depthX / 2, top + plotH + 18 + idx * 14);
      });

      // Value
      ctx.fillStyle = '#111827';
      ctx.font = '12px Arial';
      ctx.textAlign = 'center';
      ctx.fillText(`${p.value.toFixed(2)}${opts.valueSuffix || ''}`, x + barW / 2 + depthX / 2, y - 6);
    });

    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

// Time span options
const TIME_SPANS = [
  { label: 'Last 24 Hours', value: '24hours', hours: 24 },
  { label: 'Last 7 Days', value: '7days', hours: 24 * 7 },
  { label: 'Last 30 Days', value: '30days', hours: 24 * 30 },
  { label: 'Custom Range', value: 'custom', hours: 0 },
];

// Custom names storage keys
const GATEWAY_NAMES_KEY = 'hydrocloud_gateway_names';
const SENSOR_NAMES_KEY = 'hydrocloud_sensor_names';

const DEFAULT_GATEWAY_LABELS: Record<string, string> = {
  '9YA123F0TFZ69A7T': 'Gateway 1',
  'AZ805X1845U5C7DL': 'Gateway 2',
};

type CustomNames = Record<string, string>;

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

interface DeviceInfo extends api.Device {
  projectName?: string;
}

export default function ProjectDataReport() {
  const [, setLocation] = useLocation();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);

  // Device selection
  const [devices, setDevices] = useState<DeviceInfo[]>([]);
  const [selectedDevices, setSelectedDevices] = useState<string[]>([]);

  // Date range
  const [timeSpan, setTimeSpan] = useState('7days');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Data
  const [readings, setReadings] = useState<api.CalibratedReading[]>([]);
  const [gatewayNames, setGatewayNames] = useState<CustomNames>(() => loadGatewayNames());
  const [sensorNames, setSensorNames] = useState<CustomNames>(() => loadSensorNames());

  const getDeviceDisplayName = useCallback(
    (gatewayId: string, fallbackName?: string) => {
      const custom = (gatewayNames[gatewayId] || '').trim();
      if (custom) {
        return custom;
      }
      let fallback = (fallbackName || '').trim();
      if (fallback) {
        const normalizedFallback = fallback.replace(/^device\s+/i, '').trim();
        if (normalizedFallback === gatewayId || fallback === gatewayId) {
          fallback = '';
        }
      }
      if (fallback) {
        return fallback;
      }
      const defaultLabel = DEFAULT_GATEWAY_LABELS[gatewayId];
      if (defaultLabel) {
        return defaultLabel;
      }
      return `Gateway ${gatewayId.slice(-4)}`;
    },
    [gatewayNames]
  );

  // Prefer DB-saved names (so PDFs use the same user-defined labels everywhere)
  useEffect(() => {
    const loadNamesFromDb = async () => {
      try {
        const settings = await api.getUserSettings();
        const dbGatewayNames = settings?.gateway_names || {};
        const dbSensorNames = settings?.sensor_names || {};

        setGatewayNames(prev => ({ ...prev, ...dbGatewayNames }));
        setSensorNames(prev => ({ ...prev, ...dbSensorNames }));
      } catch {
        // ignore; localStorage fallback still works
      }
    };

    if (isAuthenticated) {
      loadNamesFromDb();
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      setLocation("/");
    }
  }, [isAuthenticated, authLoading, setLocation]);

  // Load devices from database
  useEffect(() => {
    const loadDevices = async () => {
      try {
        const deviceList = await api.getDevices();

        // Exclude LoRaWAN virtual gateways — this frontend is for Modbus radar devices only
        const radarDevices = deviceList.filter(d => !d.gateway_id.startsWith('LORAWAN_'));

        // Add project grouping based on location or other criteria
        const devicesWithProjects = radarDevices.map(device => ({
          ...device,
          projectName: device.location || 'Ungrouped',
        }));

        setDevices(devicesWithProjects);
      } catch (error) {
        console.error('Error loading devices:', error);
        toast.error('Failed to load devices');
      }
    };

    if (isAuthenticated) {
      loadDevices();
    }
  }, [isAuthenticated]);

  // Group devices by project
  const projectGroups = useMemo(() => {
    const groups = new Map<string, DeviceInfo[]>();

    devices.forEach(device => {
      const project = device.projectName || 'Ungrouped';
      if (!groups.has(project)) {
        groups.set(project, []);
      }
      groups.get(project)!.push(device);
    });

    return Array.from(groups.entries()).map(([name, devices]) => ({
      name,
      devices: devices.sort((a, b) =>
        getDeviceDisplayName(a.gateway_id, a.name).localeCompare(
          getDeviceDisplayName(b.gateway_id, b.name)
        )
      ),
    }));
  }, [devices, getDeviceDisplayName]);

  // Toggle device selection
  const toggleDevice = (gatewayId: string) => {
    setSelectedDevices(prev =>
      prev.includes(gatewayId)
        ? prev.filter(id => id !== gatewayId)
        : [...prev, gatewayId]
    );
  };

  // Toggle all devices in a project
  const toggleProject = (projectDevices: DeviceInfo[]) => {
    const projectGatewayIds = projectDevices.map(d => d.gateway_id);
    const allSelected = projectGatewayIds.every(id => selectedDevices.includes(id));

    if (allSelected) {
      setSelectedDevices(prev => prev.filter(id => !projectGatewayIds.includes(id)));
    } else {
      setSelectedDevices(prev => [...new Set([...prev, ...projectGatewayIds])]);
    }
  };

  // Fetch data
  const fetchData = async () => {
    if (selectedDevices.length === 0) {
      toast.error('Please select at least one device');
      return;
    }

    setLoading(true);
    try {
      let start_date = '';
      let end_date = '';

      if (timeSpan === 'custom') {
        if (!startDate || !endDate) {
          toast.error('Please select start and end dates');
          setLoading(false);
          return;
        }
        start_date = new Date(startDate).toISOString();
        end_date = new Date(endDate).toISOString();
      } else {
        const span = TIME_SPANS.find(s => s.value === timeSpan);
        if (span && span.hours > 0) {
          const now = new Date();
          end_date = now.toISOString();
          const past = new Date(now.getTime() - span.hours * 60 * 60 * 1000);
          start_date = past.toISOString();
        }
      }

      // Fetch data for all selected devices
      const allReadings: api.CalibratedReading[] = [];

      for (const gatewayId of selectedDevices) {
        try {
          const data = await api.getCalibratedReadings({
            gateway_id: gatewayId,
            start_date,
            end_date,
            page_size: 5000,
          });
          allReadings.push(...data);
        } catch (error) {
          console.error(`Failed to fetch data for ${gatewayId}:`, error);
        }
      }

      // Sort by timestamp
      allReadings.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

      setReadings(allReadings);
      toast.success(`Loaded ${allReadings.length} readings from ${selectedDevices.length} device(s)`);
    } catch (error) {
      toast.error('Failed to fetch data');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  // Calculate summary statistics
  const summary = useMemo(() => {
    if (readings.length === 0) return null;

    const byGatewayChannel = new Map<string, api.CalibratedReading[]>();

    readings.forEach(r => {
      const key = `${r.gateway_id}_${r.channel}`;
      if (!byGatewayChannel.has(key)) {
        byGatewayChannel.set(key, []);
      }
      byGatewayChannel.get(key)!.push(r);
    });

    const sensors = Array.from(byGatewayChannel.entries()).map(([key, rdgs]) => {
      const [gatewayId, channel] = key.split('_');
      const levels = rdgs.map(r => r.level_meters);
      const volumes = rdgs.map(r => r.volume_liters);

      const first = rdgs[0];
      const last = rdgs[rdgs.length - 1];

      const tankHeight = safeNumber(last?.tank_height, safeNumber(first?.tank_height, 0));
      const latestLevel = levels[levels.length - 1];
      const latestVolume = volumes[volumes.length - 1];
      const firstVolume = volumes[0];
      const fillPct = tankHeight > 0 ? (latestLevel / tankHeight) * 100 : null;

      // Find device info from loaded devices
      const device = devices.find(d => d.gateway_id === gatewayId);
      const displayGatewayName = getDeviceDisplayName(gatewayId, device?.name);

      const userTankName = (sensorNames[key] || '').trim();
      const displayTankName = userTankName || `Tank ${channel}`;

      return {
        key,
        gatewayId,
        channel,
        deviceName: displayGatewayName,
        deviceLocation: device?.location || '',
        gatewayName: displayGatewayName,
        sensorName: displayTankName,
        count: rdgs.length,
        avgLevel: levels.reduce((a, b) => a + b, 0) / levels.length,
        minLevel: Math.min(...levels),
        maxLevel: Math.max(...levels),
        latestLevel,
        avgVolume: volumes.reduce((a, b) => a + b, 0) / volumes.length,
        latestVolume,
        firstVolume,
        netVolumeChangeLiters: safeNumber(latestVolume, 0) - safeNumber(firstVolume, 0),
        tankHeight,
        latestFillPercent: fillPct,
      };
    });

    return {
      totalReadings: readings.length,
      sensors,
      dateRange: {
        start: new Date(readings[0].timestamp).toLocaleString(),
        end: new Date(readings[readings.length - 1].timestamp).toLocaleString(),
      }
    };
  }, [readings, devices, sensorNames, getDeviceDisplayName]);

  // Generate Executive Excel Report
  const generateExecutiveExcel = () => {
    if (!summary) {
      toast.error('No data available');
      return;
    }

    setGenerating(true);
    try {
      const wb = XLSX.utils.book_new();

      // Summary Sheet
      const summaryData = [
        ['HydroCloud Water Level Monitoring System'],
        ['Executive Summary Report'],
        [''],
        ['Report Generated:', new Date().toLocaleString()],
        ['Date Range:', `${summary.dateRange.start} to ${summary.dateRange.end}`],
        ['Total Readings:', summary.totalReadings],
        ['Total Devices:', summary.sensors.length],
        [''],
        ['Tank Group', 'Location', 'Tank', 'Gateway ID', 'Avg Level (m)', 'Latest Level (m)', 'Avg Volume (L)', 'Latest Volume (L)'],
        ...summary.sensors.map(s => [
          s.deviceName,
          s.deviceLocation,
          s.sensorName,
          s.gatewayId,
          s.avgLevel.toFixed(2),
          s.latestLevel.toFixed(2),
          Math.round(s.avgVolume),
          Math.round(s.latestVolume),
        ]),
      ];

      const ws = XLSX.utils.aoa_to_sheet(summaryData);

      // Style the header
      ws['!cols'] = [
        { wch: 25 }, { wch: 20 }, { wch: 15 }, { wch: 20 },
        { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 15 }
      ];

      XLSX.utils.book_append_sheet(wb, ws, 'Executive Summary');

      // Download
      XLSX.writeFile(wb, `hydrocloud-executive-report-${new Date().toISOString().split('T')[0]}.xlsx`);
      toast.success('Executive Excel report generated');
    } catch (error) {
      toast.error('Failed to generate Excel report');
      console.error(error);
    } finally {
      setGenerating(false);
    }
  };

  // Generate Operations Excel Report
  const generateOperationsExcel = () => {
    if (readings.length === 0) {
      toast.error('No data available');
      return;
    }

    setGenerating(true);
    try {
      const wb = XLSX.utils.book_new();

      // Detailed readings sheet
      const detailedData = [
        ['Timestamp', 'Tank Group', 'Location', 'Gateway ID', 'Channel', 'Tank Name', 'Level (m)', 'Volume (L)', 'Tank Height (m)', 'Tank Radius (m)'],
        ...readings.map(r => {
          const device = devices.find(d => d.gateway_id === r.gateway_id);
          const displayGatewayName = getDeviceDisplayName(r.gateway_id, device?.name);
          const key = `${r.gateway_id}_${r.channel}`;
          const displayTankName = (sensorNames[key] || '').trim() || `Tank ${r.channel}`;
          return [
            new Date(r.timestamp).toLocaleString(),
            displayGatewayName,
            device?.location || '',
            r.gateway_id,
            r.channel,
            displayTankName,
            r.level_meters.toFixed(2),
            Math.round(r.volume_liters),
            r.tank_height.toFixed(2),
            r.tank_radius.toFixed(2),
          ];
        }),
      ];

      const ws = XLSX.utils.aoa_to_sheet(detailedData);
      ws['!cols'] = [
        { wch: 20 }, { wch: 25 }, { wch: 20 }, { wch: 18 },
        { wch: 10 }, { wch: 20 }, { wch: 12 }, { wch: 12 }, { wch: 15 }, { wch: 15 }
      ];

      XLSX.utils.book_append_sheet(wb, ws, 'Detailed Readings');

      // Summary by tank
      if (summary) {
        const summaryByChannel = [
          ['Tank Statistics'],
          [''],
          ['Tank Group', 'Location', 'Tank', 'Gateway ID', 'Total Readings', 'Avg Level (m)', 'Min Level (m)', 'Max Level (m)', 'Latest Level (m)'],
          ...summary.sensors.map(s => [
            s.deviceName,
            s.deviceLocation,
            s.sensorName,
            s.gatewayId,
            s.count,
            s.avgLevel.toFixed(2),
            s.minLevel.toFixed(2),
            s.maxLevel.toFixed(2),
            s.latestLevel.toFixed(2),
          ]),
        ];

        const wsSummary = XLSX.utils.aoa_to_sheet(summaryByChannel);
        wsSummary['!cols'] = [
          { wch: 25 }, { wch: 20 }, { wch: 15 }, { wch: 18 },
          { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 15 }
        ];
        XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary by Tank');
      }

      XLSX.writeFile(wb, `hydrocloud-operations-report-${new Date().toISOString().split('T')[0]}.xlsx`);
      toast.success('Operations Excel report generated');
    } catch (error) {
      toast.error('Failed to generate Excel report');
      console.error(error);
    } finally {
      setGenerating(false);
    }
  };

  // Generate Executive PDF Report
  const generateExecutivePDF = () => {
    if (!summary) {
      toast.error('No data available');
      return;
    }

    setGenerating(true);
    try {
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();

      const ensureSpace = (needed: number, currentY: number) => {
        if (currentY + needed <= pageHeight - 12) return currentY;
        doc.addPage();
        return 14;
      };

      // Header
      doc.setFillColor(12, 35, 64);
      doc.rect(0, 0, pageWidth, 40, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFontSize(22);
      doc.text(`${APP_NAME} Water Monitoring`, pageWidth / 2, 15, { align: 'center' });

      doc.setFontSize(16);
      doc.text('Executive Summary Report', pageWidth / 2, 27, { align: 'center' });

      // Report Info
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(10);
      let yPos = 50;
      doc.text(`Generated: ${new Date().toLocaleString()}`, 14, yPos);
      yPos += 6;
      doc.text(`Date Range: ${summary.dateRange.start} to ${summary.dateRange.end}`, 14, yPos);
      yPos += 6;
      doc.text(`Total Readings: ${summary.totalReadings}`, 14, yPos);
      yPos += 6;
      doc.text(`Total Tanks: ${summary.sensors.length}`, 14, yPos);

      const totalStoredLiters = summary.sensors.reduce((acc, s) => acc + safeNumber(s.latestVolume, 0), 0);
      const totalStoredML = litersToMegalitres(totalStoredLiters);
      const avgFillPct = (() => {
        const vals = summary.sensors
          .map(s => s.latestFillPercent)
          .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
        if (vals.length === 0) return null;
        return vals.reduce((a, b) => a + b, 0) / vals.length;
      })();

      yPos += 6;
      doc.text(`Total Water Recorded (Stored): ${totalStoredML.toFixed(2)} ML`, 14, yPos);
      yPos += 6;
      doc.text(`Average Fill Level: ${avgFillPct !== null ? avgFillPct.toFixed(1) + '%' : 'N/A'}`, 14, yPos);

      // Simple Charts
      yPos += 10;
      const topByStored = [...summary.sensors]
        .sort((a, b) => safeNumber(b.latestVolume) - safeNumber(a.latestVolume))
        .slice(0, 6);

      const storedLabels = topByStored.map(s => `${s.deviceName} ${s.sensorName}`.trim());
      const storedValues = topByStored.map(s => litersToMegalitres(safeNumber(s.latestVolume, 0)));

      const storedChart = renderBarChartPng({
        title: 'Top Tanks by Stored Water (ML)',
        labels: storedLabels,
        values: storedValues,
        valueSuffix: ' ML',
      });

      if (storedChart) {
        yPos = ensureSpace(70, yPos);
        doc.addImage(storedChart, 'PNG', 14, yPos, pageWidth - 28, 60);
        yPos += 68;
      }

      const topByFill = [...summary.sensors]
        .filter(s => typeof s.latestFillPercent === 'number' && Number.isFinite(s.latestFillPercent))
        .sort((a, b) => safeNumber(b.latestFillPercent) - safeNumber(a.latestFillPercent))
        .slice(0, 6);
      const fillLabels = topByFill.map(s => `${s.deviceName} ${s.sensorName}`.trim());
      const fillValues = topByFill.map(s => safeNumber(s.latestFillPercent, 0));
      const fillChart = renderBarChartPng({
        title: 'Top Tanks by Fill Level (%)',
        labels: fillLabels,
        values: fillValues,
        valueSuffix: '%',
      });

      if (fillChart) {
        yPos = ensureSpace(70, yPos);
        doc.addImage(fillChart, 'PNG', 14, yPos, pageWidth - 28, 60);
        yPos += 68;
      }

      // Best Performing Tanks Table (by fill % then stored water)
      yPos += 4;
      yPos = ensureSpace(40, yPos);
      const bestPerformers = [...summary.sensors]
        .sort((a, b) => {
          const aFill = typeof a.latestFillPercent === 'number' ? a.latestFillPercent : -1;
          const bFill = typeof b.latestFillPercent === 'number' ? b.latestFillPercent : -1;
          if (bFill !== aFill) return bFill - aFill;
          return safeNumber(b.latestVolume) - safeNumber(a.latestVolume);
        })
        .slice(0, 10);

      autoTable(doc, {
        startY: yPos,
        head: [['Tank Group', 'Tank', 'Stored (ML)', 'Fill %', 'Avg Level (m)']],
        body: bestPerformers.map(s => [
          s.deviceName.substring(0, 28),
          s.sensorName,
          litersToMegalitres(safeNumber(s.latestVolume, 0)).toFixed(2),
          typeof s.latestFillPercent === 'number' ? s.latestFillPercent.toFixed(1) : 'N/A',
          s.avgLevel.toFixed(2),
        ]),
        theme: 'grid',
        headStyles: { fillColor: [0, 102, 161], textColor: 255 },
        styles: { fontSize: 8 },
      });

      // Insights
      const finalY = (doc as any).lastAutoTable.finalY || yPos;
      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.text('Key Insights:', 14, finalY + 15);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      let insightY = finalY + 23;

      const highestSensor = summary.sensors.reduce((a, b) => a.latestLevel > b.latestLevel ? a : b);
      const lowestSensor = summary.sensors.reduce((a, b) => a.latestLevel < b.latestLevel ? a : b);

      doc.text(`• Highest water level: ${highestSensor.deviceName} - ${highestSensor.sensorName} (${highestSensor.latestLevel.toFixed(2)}m)`, 14, insightY);
      insightY += 6;
      doc.text(`• Lowest water level: ${lowestSensor.deviceName} - ${lowestSensor.sensorName} (${lowestSensor.latestLevel.toFixed(2)}m)`, 14, insightY);
      insightY += 6;
      doc.text(`• Average across all sensors: ${(summary.sensors.reduce((a, b) => a + b.avgLevel, 0) / summary.sensors.length).toFixed(2)}m`, 14, insightY);
      insightY += 6;
      doc.text(`• Total stored water (end of period): ${totalStoredML.toFixed(2)} ML`, 14, insightY);

      doc.save(`chirongo-cloud-executive-${new Date().toISOString().split('T')[0]}.pdf`);
      toast.success('Executive PDF report generated');
    } catch (error) {
      toast.error('Failed to generate PDF report');
      console.error(error);
    } finally {
      setGenerating(false);
    }
  };

  // Generate Operations PDF Report
  const generateOperationsPDF = () => {
    if (readings.length === 0) {
      toast.error('No data available');
      return;
    }

    setGenerating(true);
    try {
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();

      const ensureSpace = (needed: number, currentY: number) => {
        if (currentY + needed <= pageHeight - 12) return currentY;
        doc.addPage();
        return 14;
      };

      // Header
      doc.setFillColor(12, 35, 64);
      doc.rect(0, 0, pageWidth, 40, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFontSize(22);
      doc.text(`${APP_NAME} Water Monitoring`, pageWidth / 2, 15, { align: 'center' });

      doc.setFontSize(16);
      doc.text('Operations Detailed Report', pageWidth / 2, 27, { align: 'center' });

      // Report Info
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(10);
      let yPos = 50;
      doc.text(`Generated: ${new Date().toLocaleString()}`, 14, yPos);
      yPos += 6;
      doc.text(`Total Records: ${readings.length}`, 14, yPos);

      // Data history charts (Level over time) for each selected sensor
      if (summary) {
        const byKey = new Map<string, api.CalibratedReading[]>();
        readings.forEach(r => {
          const key = `${r.gateway_id}_${r.channel}`;
          if (!byKey.has(key)) byKey.set(key, []);
          byKey.get(key)!.push(r);
        });

        const keys = Array.from(byKey.keys()).slice(0, 3); // keep PDF reasonable (2 charts per sensor)
        yPos += 10;
        doc.setFontSize(11);
        doc.setFont('helvetica', 'bold');
        doc.text('Data History Charts', 14, yPos);
        doc.setFont('helvetica', 'normal');
        yPos += 6;

        for (const key of keys) {
          const rdgs = (byKey.get(key) || []).slice();
          rdgs.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

          const [gatewayId, channel] = key.split('_');
          const device = devices.find(d => d.gateway_id === gatewayId);
          const displayName = getDeviceDisplayName(gatewayId, device?.name);
          const baseName = `${displayName} ${sensorNames[key] || channel}`.trim();

          const levelTitle = `${baseName} - Level (m)`;
          const levelPoints: ChartPoint[] = rdgs.map(r => ({
            t: new Date(r.timestamp).toLocaleString(),
            v: safeNumber(r.level_meters, 0),
          }));
          const levelImg = renderLineChartPng({ title: levelTitle, points: levelPoints, valueSuffix: 'm' });

          if (levelImg) {
            yPos = ensureSpace(70, yPos);
            doc.addImage(levelImg, 'PNG', 14, yPos, pageWidth - 28, 60);
            yPos += 66;
          }

          const volTitle = `${baseName} - Volume (L)`;
          const volPoints: ChartPoint[] = rdgs.map(r => ({
            t: new Date(r.timestamp).toLocaleString(),
            v: safeNumber(r.volume_liters, 0),
          }));
          const volImg = renderLineChartPng({ title: volTitle, points: volPoints, valueSuffix: '' });
          if (volImg) {
            yPos = ensureSpace(70, yPos);
            doc.addImage(volImg, 'PNG', 14, yPos, pageWidth - 28, 60);
            yPos += 66;
          }
        }

        if (byKey.size > keys.length) {
          yPos = ensureSpace(10, yPos);
          doc.setFontSize(9);
          doc.setTextColor(107, 114, 128);
          doc.text(`Note: Showing charts for first ${keys.length} sensors. Narrow selection for more.`, 14, yPos);
          doc.setTextColor(0, 0, 0);
        }
      }

      // Detailed Table (last 100 readings to fit in PDF)
      yPos += 12;
      const displayReadings = readings.slice(-100);

      autoTable(doc, {
        startY: yPos,
        head: [['Timestamp', 'Device', 'Sensor', 'Level (m)', 'Volume (L)']],
        body: displayReadings.map(r => {
          const device = devices.find(d => d.gateway_id === r.gateway_id);
          const displayName = getDeviceDisplayName(r.gateway_id, device?.name);
          return [
            new Date(r.timestamp).toLocaleString(),
            displayName.substring(0, 18),
            (r.sensor_name || r.channel).substring(0, 12),
            r.level_meters.toFixed(2),
            Math.round(r.volume_liters).toLocaleString(),
          ];
        }),
        theme: 'striped',
        headStyles: { fillColor: [0, 102, 161], textColor: 255 },
        styles: { fontSize: 8 },
        columnStyles: {
          0: { cellWidth: 35 },
          1: { cellWidth: 35 },
          2: { cellWidth: 30 },
          3: { cellWidth: 25 },
          4: { cellWidth: 25 },
        },
      });

      if (readings.length > 100) {
        const finalY = (doc as any).lastAutoTable.finalY || yPos;
        doc.setFontSize(9);
        doc.setTextColor(200, 0, 0);
        doc.text(`Note: Showing last 100 of ${readings.length} total readings. Download Excel for complete data.`, 14, finalY + 10);
      }

      doc.save(`chirongo-cloud-operations-${new Date().toISOString().split('T')[0]}.pdf`);
      toast.success('Operations PDF report generated');
    } catch (error) {
      toast.error('Failed to generate PDF report');
      console.error(error);
    } finally {
      setGenerating(false);
    }
  };

  if (!isAuthenticated) {
    return null;
  }

  return (
    <Layout title="Project Data Report">
      <AnimatedList>
        <div className="space-y-6">
          {/* Header */}
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-xl neu-raised bg-gradient-to-br from-[#3d4468] to-[#6c7293] flex items-center justify-center">
              <FileText className="w-7 h-7 text-[#FFFDF7]" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[#3d4468]">Project Data Report</h1>
              <p className="text-[#6c7293]">Generate executive summaries and detailed operations reports</p>
            </div>
          </div>

          {/* Device Selection */}
          <div className="grid lg:grid-cols-4 gap-6">
            {/* Project/Device List */}
            <div className="lg:col-span-1">
              <div className="neu-card p-6 space-y-4">
                <h2 className="text-lg font-semibold text-[#3d4468] flex items-center gap-2">
                  <Filter className="w-5 h-5" />
                  Select Devices
                </h2>

                <div className="space-y-3 max-h-96 overflow-y-auto">
                  {projectGroups.map(project => (
                    <div key={project.name} className="space-y-2">
                      {/* Project Header */}
                      <div className="flex items-center justify-between p-2 bg-[#edf0f4] rounded-lg">
                        <span className="font-medium text-sm text-[#3d4468]">
                          {project.name}
                        </span>
                        <button
                          onClick={() => toggleProject(project.devices)}
                          className="text-xs text-[#6c7293] hover:text-[#6c7293] font-medium"
                        >
                          {project.devices.every(d => selectedDevices.includes(d.gateway_id)) ? 'Deselect All' : 'Select All'}
                        </button>
                      </div>

                      {/* Devices */}
                      <div className="space-y-1 pl-2">
                        {project.devices.map(device => (
                          <label
                            key={device.id}
                            className={`flex items-start gap-2 p-2 rounded-lg cursor-pointer transition-colors ${selectedDevices.includes(device.gateway_id)
                              ? 'neu-pressed'
                              : 'hover:bg-[#edf0f4] border border-transparent'
                              }`}
                          >
                            <input
                              type="checkbox"
                              checked={selectedDevices.includes(device.gateway_id)}
                              onChange={() => toggleDevice(device.gateway_id)}
                              className="mt-1 w-4 h-4 rounded text-[#6c7293] focus:ring-blue-500"
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-[#3d4468] truncate">
                                {getDeviceDisplayName(device.gateway_id, device.name)}
                              </p>
                              <p className="text-xs text-[#9499b7] truncate">
                                {device.gateway_id}
                              </p>
                            </div>
                            {device.is_online && (
                              <CheckCircle className="w-4 h-4 text-green-500 flex-shrink-0 mt-0.5" />
                            )}
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}

                  {projectGroups.length === 0 && (
                    <p className="text-sm text-[#9499b7] text-center py-8">
                      No devices available. Add devices in Device Management.
                    </p>
                  )}
                </div>

                {selectedDevices.length > 0 && (
                  <div className="pt-3">
                    <p className="text-sm text-[#6c7293]">
                      <span className="font-semibold text-[#3d4468]">{selectedDevices.length}</span> device(s) selected
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Configuration */}
            <div className="lg:col-span-3">
              <div className="neu-card p-6 space-y-4">
                <h2 className="text-lg font-semibold text-[#3d4468] flex items-center gap-2">
                  <Calendar className="w-5 h-5" />
                  Report Configuration
                </h2>

                <div className="grid md:grid-cols-2 gap-4">
                  {/* Time Span */}
                  <div>
                    <label className="block text-sm font-medium text-[#3d4468] mb-2">Time Period</label>
                    <select
                      value={timeSpan}
                      onChange={(e) => setTimeSpan(e.target.value)}
                      className="w-full px-4 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      {TIME_SPANS.map(span => (
                        <option key={span.value} value={span.value}>{span.label}</option>
                      ))}
                    </select>
                  </div>

                  {/* Placeholder for alignment */}
                  <div></div>

                  {/* Custom Date Range */}
                  {timeSpan === 'custom' && (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-[#3d4468] mb-2">Start Date</label>
                        <input
                          type="datetime-local"
                          value={startDate}
                          onChange={(e) => setStartDate(e.target.value)}
                          className="w-full px-4 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-[#3d4468] mb-2">End Date</label>
                        <input
                          type="datetime-local"
                          value={endDate}
                          onChange={(e) => setEndDate(e.target.value)}
                          className="w-full px-4 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </>
                  )}
                </div>

                <button
                  onClick={fetchData}
                  disabled={loading || selectedDevices.length === 0}
                  className="w-full md:w-auto px-6 py-2 neu-btn text-[#3d4468] rounded-lg disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Loading Data...
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      Load Data
                    </>
                  )}
                </button>
              </div>
            </div>

          </div>

          {/* Summary Stats */}
          {summary && (
            <div className="grid md:grid-cols-3 gap-4">
              <div className="neu-card p-6">
                <div className="flex items-center gap-3 mb-2">
                  <Droplets className="w-8 h-8 text-blue-500" />
                  <div>
                    <p className="text-sm text-[#6c7293]">Total Readings</p>
                    <p className="text-2xl font-bold text-[#3d4468]">{summary.totalReadings.toLocaleString()}</p>
                  </div>
                </div>
              </div>

              <div className="neu-card p-6">
                <div className="flex items-center gap-3 mb-2">
                  <CheckCircle className="w-8 h-8 text-emerald-500" />
                  <div>
                    <p className="text-sm text-[#6c7293]">Active Sensors</p>
                    <p className="text-2xl font-bold text-[#3d4468]">{summary.sensors.length}</p>
                  </div>
                </div>
              </div>

              <div className="neu-card p-6">
                <div className="flex items-center gap-3 mb-2">
                  <TrendingUp className="w-8 h-8 text-cyan-500" />
                  <div>
                    <p className="text-sm text-[#6c7293]">Avg Water Level</p>
                    <p className="text-2xl font-bold text-[#3d4468]">
                      {(summary.sensors.reduce((a, b) => a + b.avgLevel, 0) / summary.sensors.length).toFixed(2)}m
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Report Generation Buttons */}
          {readings.length > 0 && (
            <div className="neu-card p-6 space-y-6">
              <h2 className="text-lg font-semibold text-[#3d4468]">Generate Reports</h2>

              <div className="grid md:grid-cols-2 gap-6">
                {/* Executive Reports */}
                <div className="space-y-4">
                  <h3 className="font-medium text-[#3d4468] flex items-center gap-2">
                    <FileBarChart className="w-5 h-5 text-purple-500" />
                    Executive Reports
                  </h3>
                  <p className="text-sm text-[#6c7293]">Summary figures, graphs, and key insights for decision makers</p>

                  <div className="space-y-2">
                    <button
                      onClick={generateExecutiveExcel}
                      disabled={generating}
                      className="w-full px-4 py-3 neu-btn text-[#3d4468] rounded-lg disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      <FileSpreadsheet className="w-5 h-5" />
                      Download Executive Excel
                    </button>

                    <button
                      onClick={generateExecutivePDF}
                      disabled={generating}
                      className="w-full px-4 py-3 neu-btn text-[#cc0000] rounded-lg disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      <FileText className="w-5 h-5" />
                      Download Executive PDF
                    </button>
                  </div>
                </div>

                {/* Operations Reports */}
                <div className="space-y-4">
                  <h3 className="font-medium text-[#3d4468] flex items-center gap-2">
                    <AlertCircle className="w-5 h-5 text-orange-500" />
                    Operations Reports
                  </h3>
                  <p className="text-sm text-[#6c7293]">Detailed readings, sensor statistics, and operational data</p>

                  <div className="space-y-2">
                    <button
                      onClick={generateOperationsExcel}
                      disabled={generating}
                      className="w-full px-4 py-3 neu-btn text-[#3d4468] rounded-lg disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      <FileSpreadsheet className="w-5 h-5" />
                      Download Operations Excel
                    </button>

                    <button
                      onClick={generateOperationsPDF}
                      disabled={generating}
                      className="w-full px-4 py-3 neu-btn text-[#3d4468] rounded-lg disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      <FileText className="w-5 h-5" />
                      Download Operations PDF
                    </button>
                  </div>
                </div>
              </div>

              {generating && (
                <div className="flex items-center justify-center gap-2 text-[#6c7293]">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Generating report...</span>
                </div>
              )}
            </div>
          )}

          {/* No Data Message */}
          {!loading && readings.length === 0 && (
            <div className="neu-card p-12 text-center">
              <FileText className="w-16 h-16 text-[#9499b7]/70 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-[#3d4468] mb-2">No Data Available</h3>
              <p className="text-[#6c7293]">Select filters and click "Load Data" to generate reports</p>
            </div>
          )}
        </div>
      </AnimatedList>
    </Layout>
  );
}
