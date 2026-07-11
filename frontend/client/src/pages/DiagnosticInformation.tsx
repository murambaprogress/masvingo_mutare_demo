/**
 * Diagnostic Information Page
 * Comprehensive diagnostic information for gateways.
 */

import { useCallback, useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import Layout from "@/components/Layout";
import { API_BASE_URL, getToken } from "@/lib/api";
import {
  Activity,
  CheckCircle,
  XCircle,
  Loader2,
  Play,
  RefreshCw,
  Wifi,
  WifiOff,
  Clock,
  MessageSquare,
  AlertTriangle,
  Server,
  Radio,
  Database,
  FileText,
  Download,
  Zap,
  Signal,
  Timer,
  Hash,
  Calendar,
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
} from "lucide-react";
import { toast } from "sonner";
import { AnimatedList } from "@/components/ui/animated-list";

// Gateway configuration loaded from API
interface GatewayConfig {
  id: string;
  defaultName: string;
  tankCount: number;
}

// Custom names storage key
const GATEWAY_NAMES_KEY = 'hydrocloud_gateway_names';
type CustomNames = Record<string, string>;

function loadGatewayNames(): CustomNames {
  try {
    const stored = localStorage.getItem(GATEWAY_NAMES_KEY);
    return stored ? JSON.parse(stored) : {};
  } catch { return {}; }
}

function getGatewayName(gatewayId: string, customNames: CustomNames, gateways: GatewayConfig[]): string {
  if (customNames[gatewayId]) return customNames[gatewayId];
  const gateway = gateways.find(g => g.id === gatewayId);
  return gateway?.defaultName || gatewayId;
}

interface GatewayStatus {
  gateway_id: string;
  is_online: boolean;
  last_seen: string;
  message_count: number;
}

interface GatewayMessage {
  id: number;
  gateway_id: string;
  topic: string;
  payload_raw: string;
  device_time: string;
  received_at: string;
}

interface DiagnosticTest {
  id: string;
  name: string;
  status: "pending" | "running" | "passed" | "failed";
  result?: string;
  details?: string;
}

interface GatewayDiagnostics {
  gateway_id: string;
  name: string;
  status: GatewayStatus | null;
  messages: GatewayMessage[];
  isOnline: boolean;
  lastSeenText: string;
  secondsSinceLastSeen: number;
  messageRate: number;
  tests: DiagnosticTest[];
}

export default function DiagnosticInformation() {
  const [, setLocation] = useLocation();
  const { isAuthenticated } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [gatewayNames] = useState<CustomNames>(() => loadGatewayNames());
  const [diagnostics, setDiagnostics] = useState<GatewayDiagnostics[]>([]);
  const [selectedGateway, setSelectedGateway] = useState<string>('');
  const [expandedMessages, setExpandedMessages] = useState<Set<number>>(new Set());
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [runningTests, setRunningTests] = useState(false);

  // Dynamic gateways loaded from API
  const [gateways, setGateways] = useState<GatewayConfig[]>([]);
  const [gatewaysLoading, setGatewaysLoading] = useState(true);

  // Real-time clock for updating "last seen" display
  const [currentTime, setCurrentTime] = useState<Date>(new Date());

  useEffect(() => {
    if (!isAuthenticated) {
      setLocation("/");
    }
  }, [isAuthenticated, setLocation]);

  // Update current time every second for accurate "last seen" display
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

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
          console.log('[DiagnosticInformation] Loaded gateways from API:', data);

          // Known gateway tank counts — 9YA123F0TFZ69A7T has 3 tanks (AI1/2/3),
          // AZ805X1845U5C7DL has 2 tanks (AI1/2).
          const KNOWN_TANK_COUNTS: Record<string, number> = {
            '9YA123F0TFZ69A7T': 3,
            'AZ805X1845U5C7DL': 2,
          };

          // Convert API response to GatewayConfig format
          const gatewayConfigs: GatewayConfig[] = data.map((gw, index) => ({
            id: gw.gateway_id,
            defaultName: `District ${index + 1}`,
            tankCount: KNOWN_TANK_COUNTS[gw.gateway_id] ?? 3,
          }));

          setGateways(gatewayConfigs);

          // Select first gateway if none selected
          if (gatewayConfigs.length > 0 && !selectedGateway) {
            setSelectedGateway(gatewayConfigs[0].id);
          }
        }
      } catch (error) {
        console.error('[DiagnosticInformation] Error loading gateways:', error);
      } finally {
        setGatewaysLoading(false);
      }
    };

    loadGateways();
  }, []);

  const fetchDiagnostics = useCallback(async () => {
    // Wait for gateways to load
    if (gatewaysLoading || gateways.length === 0) {
      return;
    }

    const token = getToken();
    const now = new Date();

    try {
      const statusRes = await fetch(`${API_BASE_URL}/api/gateways/`, {
        headers: { Authorization: `Token ${token}` },
      });
      const statuses: GatewayStatus[] = statusRes.ok ? await statusRes.json() : [];
      const statusMap: Record<string, GatewayStatus> = {};
      statuses.forEach(s => { statusMap[s.gateway_id] = s; });

      const diagnosticsData: GatewayDiagnostics[] = await Promise.all(
        gateways.map(async (gw) => {
          const status = statusMap[gw.id] || null;

          const msgRes = await fetch(`${API_BASE_URL}/api/messages/?gateway_id=${gw.id}&limit=20`, {
            headers: { Authorization: `Token ${token}` },
          });
          const messages: GatewayMessage[] = msgRes.ok ? await msgRes.json() : [];

          const lastSeen = status?.last_seen ? new Date(status.last_seen) : null;
          const secondsSinceLastSeen = lastSeen ? (now.getTime() - lastSeen.getTime()) / 1000 : Infinity;
          const isOnline = secondsSinceLastSeen <= 3600; // 1 hour timeout

          let lastSeenText = 'Never';
          if (lastSeen) {
            if (secondsSinceLastSeen < 60) {
              lastSeenText = `${Math.floor(secondsSinceLastSeen)}s ago`;
            } else if (secondsSinceLastSeen < 3600) {
              lastSeenText = `${Math.floor(secondsSinceLastSeen / 60)} min ago`;
            } else if (secondsSinceLastSeen < 86400) {
              lastSeenText = `${Math.floor(secondsSinceLastSeen / 3600)} hours ago`;
            } else {
              lastSeenText = lastSeen.toLocaleString();
            }
          }

          const fiveMinAgo = new Date(now.getTime() - 5 * 60 * 1000);
          const recentMessages = messages.filter(m => new Date(m.received_at) >= fiveMinAgo);
          const messageRate = recentMessages.length / 5;

          const tests: DiagnosticTest[] = [
            {
              id: 'mqtt_connection',
              name: 'MQTT Connection',
              status: isOnline ? 'passed' : 'failed',
              result: isOnline ? 'Connected' : 'Disconnected',
              details: lastSeen ? `Last seen: ${lastSeen.toLocaleString()}` : 'No connection recorded'
            },
            {
              id: 'message_flow',
              name: 'Message Flow',
              status: messageRate > 0 ? 'passed' : (isOnline ? 'pending' : 'failed'),
              result: messageRate > 0 ? `${messageRate.toFixed(1)}/min` : 'No messages',
              details: `${status?.message_count || 0} total messages received`
            },
            {
              id: 'data_integrity',
              name: 'Data Integrity',
              status: 'pending',
              result: '-',
              details: 'Run test to check payload parsing'
            },
            {
              id: 'sensor_ai1',
              name: 'Sensor AI1',
              status: 'pending',
              result: '-',
              details: 'Run test to check AI1 readings'
            },
            {
              id: 'sensor_ai2',
              name: 'Sensor AI2',
              status: 'pending',
              result: '-',
              details: 'Run test to check AI2 readings'
            },
            {
              id: 'sensor_ai3',
              name: 'Sensor AI3',
              status: gw.tankCount >= 3 ? 'pending' : 'passed',
              result: gw.tankCount >= 3 ? '-' : 'N/A (2-tank district)',
              details: gw.tankCount >= 3 ? 'Run test to check AI3 readings' : 'This district only has 2 sensors'
            },
          ];

          return {
            gateway_id: gw.id,
            name: getGatewayName(gw.id, gatewayNames, gateways),
            status,
            messages,
            isOnline,
            lastSeenText,
            secondsSinceLastSeen,
            messageRate,
            tests,
          };
        })
      );

      setDiagnostics(diagnosticsData);
    } catch (error) {
      console.error('Error fetching diagnostics:', error);
      toast.error('Failed to fetch diagnostic data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [gatewayNames, gateways, gatewaysLoading]);

  useEffect(() => {
    fetchDiagnostics();
    // More frequent updates (every 5 seconds) for real-time diagnostics
    const interval = setInterval(fetchDiagnostics, 5000);
    return () => clearInterval(interval);
  }, [fetchDiagnostics]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchDiagnostics();
  };

  const runDiagnosticTests = async () => {
    setRunningTests(true);
    const token = getToken();

    setDiagnostics(prev => prev.map(d => {
      if (d.gateway_id !== selectedGateway) return d;
      return {
        ...d,
        tests: d.tests.map(t => ({ ...t, status: 'running' as const, result: 'Testing...' }))
      };
    }));

    const testOrder = ['mqtt_connection', 'message_flow', 'data_integrity', 'sensor_ai1', 'sensor_ai2', 'sensor_ai3'];

    for (const testId of testOrder) {
      await new Promise(resolve => setTimeout(resolve, 800));

      let testResult: { status: 'passed' | 'failed'; result: string; details: string } = {
        status: 'pending' as 'passed' | 'failed',
        result: '-',
        details: ''
      };

      try {
        if (testId === 'mqtt_connection') {
          const res = await fetch(`${API_BASE_URL}/api/gateways/`, {
            headers: { Authorization: `Token ${token}` },
          });
          const statuses: GatewayStatus[] = res.ok ? await res.json() : [];
          const status = statuses.find(s => s.gateway_id === selectedGateway);
          const lastSeen = status?.last_seen ? new Date(status.last_seen) : null;
          const secondsSince = lastSeen ? (Date.now() - lastSeen.getTime()) / 1000 : Infinity;
          testResult = {
            status: secondsSince <= 3600 ? 'passed' : 'failed',
            result: secondsSince <= 3600 ? 'Connected' : 'Disconnected',
            details: lastSeen ? `Last message: ${lastSeen.toLocaleString()}` : 'No messages received'
          };
        } else if (testId === 'message_flow') {
          const res = await fetch(`${API_BASE_URL}/api/messages/?gateway_id=${selectedGateway}&limit=10`, {
            headers: { Authorization: `Token ${token}` },
          });
          const messages: GatewayMessage[] = res.ok ? await res.json() : [];
          const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);
          const recent = messages.filter(m => new Date(m.received_at) >= fiveMinAgo);
          testResult = {
            status: recent.length > 0 ? 'passed' : 'failed',
            result: recent.length > 0 ? `${recent.length} msgs in 5min` : 'No recent messages',
            details: `Total messages: ${messages.length} (last 20 fetched)`
          };
        } else if (testId === 'data_integrity') {
          const res = await fetch(`${API_BASE_URL}/api/messages/?gateway_id=${selectedGateway}&limit=5`, {
            headers: { Authorization: `Token ${token}` },
          });
          const messages: GatewayMessage[] = res.ok ? await res.json() : [];
          let validCount = 0;
          let invalidCount = 0;
          messages.forEach(m => {
            try {
              const payload = JSON.parse(m.payload_raw);
              if (payload.sensorDatas && Array.isArray(payload.sensorDatas)) {
                validCount++;
              } else {
                invalidCount++;
              }
            } catch {
              invalidCount++;
            }
          });
          testResult = {
            status: invalidCount === 0 && validCount > 0 ? 'passed' : validCount > 0 ? 'passed' : 'failed',
            result: `${validCount}/${messages.length} valid`,
            details: invalidCount > 0 ? `${invalidCount} messages with parse errors` : 'All payloads parsed successfully'
          };
        } else if (testId.startsWith('sensor_')) {
          const sensorNum = testId.replace('sensor_ai', '');
          const gwConfig = gateways.find(g => g.id === selectedGateway);
          if (parseInt(sensorNum) > (gwConfig?.tankCount || 3)) {
            testResult = {
              status: 'passed',
              result: 'N/A',
              details: 'Sensor not available on this gateway'
            };
          } else {
            const res = await fetch(`${API_BASE_URL}/api/readings/latest?gateway_id=${selectedGateway}`, {
              headers: { Authorization: `Token ${token}` },
            });
            const reading = res.ok ? await res.json() : {};
            const aiValue = reading[`AI${sensorNum}`];
            if (aiValue !== null && aiValue !== undefined) {
              const isValidRange = aiValue >= 4 && aiValue <= 20;
              testResult = {
                status: isValidRange ? 'passed' : 'failed',
                result: `${aiValue.toFixed(2)} mA`,
                details: isValidRange ? 'Value within 4-20mA range' : `Value outside valid range (4-20mA)`
              };
            } else {
              testResult = {
                status: 'failed',
                result: 'No data',
                details: 'No reading available for this sensor'
              };
            }
          }
        }
      } catch (error) {
        testResult = {
          status: 'failed',
          result: 'Error',
          details: 'Test failed due to network error'
        };
      }

      setDiagnostics(prev => prev.map(d => {
        if (d.gateway_id !== selectedGateway) return d;
        return {
          ...d,
          tests: d.tests.map(t => t.id === testId ? { ...t, ...testResult } : t)
        };
      }));
    }

    setRunningTests(false);
    toast.success('Diagnostic tests complete');
  };

  const toggleMessageExpand = (id: number) => {
    setExpandedMessages(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const copyToClipboard = (text: string, id: number) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
    toast.success('Copied to clipboard');
  };

  const getStatusIcon = (status: DiagnosticTest["status"]) => {
    switch (status) {
      case "running":
        return <Loader2 className="w-5 h-5 text-[#6c7293] animate-spin" />;
      case "passed":
        return <CheckCircle className="w-5 h-5 text-[#3d4468]" />;
      case "failed":
        return <XCircle className="w-5 h-5 text-[#cc0000]" />;
      default:
        return <div className="w-5 h-5 rounded-full border-2 border-[#bec3cf]" />;
    }
  };

  const selectedDiagnostic = diagnostics.find(d => d.gateway_id === selectedGateway);

  const exportDiagnosticReport = () => {
    if (!selectedDiagnostic) return;

    const report = {
      exportDate: new Date().toISOString(),
      gateway: {
        id: selectedDiagnostic.gateway_id,
        name: selectedDiagnostic.name,
        isOnline: selectedDiagnostic.isOnline,
        lastSeen: selectedDiagnostic.status?.last_seen,
        messageCount: selectedDiagnostic.status?.message_count,
        messageRate: selectedDiagnostic.messageRate,
      },
      tests: selectedDiagnostic.tests.map(t => ({
        name: t.name,
        status: t.status,
        result: t.result,
        details: t.details,
      })),
      recentMessages: selectedDiagnostic.messages.slice(0, 10).map(m => ({
        id: m.id,
        topic: m.topic,
        receivedAt: m.received_at,
        deviceTime: m.device_time,
        payload: m.payload_raw,
      })),
    };

    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `diagnostic-report-${selectedDiagnostic.gateway_id}-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Diagnostic report exported');
  };

  if (!isAuthenticated) {
    return null;
  }

  if (gatewaysLoading || loading) {
    return (
      <Layout title="Diagnostic Information">
        <div className="flex items-center justify-center h-64">
          <Loader2 className="w-8 h-8 animate-spin text-[#6c7293]" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="Diagnostic Information">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-xl neu-raised bg-gradient-to-br from-[#3d4468] to-[#6c7293] flex items-center justify-center flex-shrink-0">
              <Activity className="w-7 h-7 text-[#FFFDF7]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-[#3d4468]">District Diagnostics</h1>
              <p className="text-[#9499b7]">MQTT connection status, message logs, and fault reporting</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className="neu-btn flex items-center gap-2 px-4 py-2 rounded-xl text-[#6c7293] hover:text-gray-800"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              onClick={exportDiagnosticReport}
              className="neu-btn flex items-center gap-2 px-4 py-2 rounded-xl text-[#6c7293] hover:text-gray-800"
            >
              <Download className="w-4 h-4" />
              Export Report
            </button>
          </div>
        </div>

        {/* Gateway Selector */}
        <div className="grid sm:grid-cols-2 gap-4">
          {diagnostics.map((diag) => (
            <button
              key={diag.gateway_id}
              onClick={() => setSelectedGateway(diag.gateway_id)}
              className={`p-4 rounded-2xl text-left transition-all ${selectedGateway === diag.gateway_id
                  ? 'neu-pressed'
                  : 'neu-card'
                }`}
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${diag.isOnline
                      ? 'bg-gradient-to-br from-[#3d4468] to-[#6c7293]'
                      : 'bg-[#bec3cf]'
                    }`}>
                    {diag.isOnline ? (
                      <Wifi className="w-6 h-6 text-[#FFFDF7]" />
                    ) : (
                      <WifiOff className="w-6 h-6 text-[#FFFDF7]" />
                    )}
                  </div>
                  <div>
                    <p className="font-semibold text-[#3d4468]">{diag.name}</p>
                    <p className="text-xs text-[#9499b7] font-mono">{diag.gateway_id}</p>
                  </div>
                </div>
                <span className={`px-3 py-1.5 rounded-lg text-xs font-bold neu-badge ${diag.isOnline
                    ? 'text-[#6c7293]'
                    : 'text-[#cc0000]'
                  }`}>
                  {diag.isOnline ? 'ONLINE' : 'OFFLINE'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-sm">
                <div className="p-2 rounded-lg bg-[#edf0f4]">
                  <p className="text-[#9499b7] text-xs">Messages</p>
                  <p className="font-bold text-[#3d4468]">{diag.status?.message_count || 0}</p>
                </div>
                <div className="p-2 rounded-lg bg-[#edf0f4]">
                  <p className="text-[#9499b7] text-xs">Rate</p>
                  <p className="font-bold text-[#3d4468]">{diag.messageRate.toFixed(1)}/min</p>
                </div>
                <div className="p-2 rounded-lg bg-[#edf0f4]">
                  <p className="text-[#9499b7] text-xs">Last Seen</p>
                  <p className="font-bold text-[#3d4468] text-xs">{diag.lastSeenText}</p>
                </div>
              </div>
            </button>
          ))}
        </div>

        {selectedDiagnostic && (
          <div className="grid lg:grid-cols-2 gap-6">
            {/* Left Column - Diagnostic Tests */}
            <div className="space-y-6">
              {/* Connection Status */}
              <div className="neu-card p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold text-[#3d4468] flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg neu-flat flex items-center justify-center">
                      <Server className="w-4 h-4 text-[#6c7293]" />
                    </div>
                    Connection Details
                  </h2>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-[#edf0f4]">
                    <div className="flex items-center gap-2 mb-1">
                      <Signal className="w-4 h-4 text-[#9499b7]/70" />
                      <span className="text-xs text-[#9499b7]">Status</span>
                    </div>
                    <p className={`font-bold ${selectedDiagnostic.isOnline ? 'text-[#3d4468]' : 'text-[#cc0000]'}`}>
                      {selectedDiagnostic.isOnline ? 'Connected' : 'Disconnected'}
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-[#edf0f4]">
                    <div className="flex items-center gap-2 mb-1">
                      <Clock className="w-4 h-4 text-[#9499b7]/70" />
                      <span className="text-xs text-[#9499b7]">Last Seen</span>
                    </div>
                    <p className="font-bold text-[#3d4468]">{selectedDiagnostic.lastSeenText}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-[#edf0f4]">
                    <div className="flex items-center gap-2 mb-1">
                      <Hash className="w-4 h-4 text-[#9499b7]/70" />
                      <span className="text-xs text-[#9499b7]">Total Messages</span>
                    </div>
                    <p className="font-bold text-[#3d4468]">{selectedDiagnostic.status?.message_count || 0}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-[#edf0f4]">
                    <div className="flex items-center gap-2 mb-1">
                      <Zap className="w-4 h-4 text-[#9499b7]/70" />
                      <span className="text-xs text-[#9499b7]">Message Rate</span>
                    </div>
                    <p className="font-bold text-[#3d4468]">{selectedDiagnostic.messageRate.toFixed(2)}/min</p>
                  </div>
                  <div className="p-4 rounded-xl bg-[#edf0f4] col-span-2">
                    <div className="flex items-center gap-2 mb-1">
                      <Timer className="w-4 h-4 text-[#9499b7]/70" />
                      <span className="text-xs text-[#9499b7]">Time Since Last Message</span>
                    </div>
                    <p className="font-bold text-[#3d4468]">
                      {selectedDiagnostic.secondsSinceLastSeen === Infinity
                        ? 'Never connected'
                        : selectedDiagnostic.secondsSinceLastSeen < 60
                          ? `${Math.floor(selectedDiagnostic.secondsSinceLastSeen)} seconds`
                          : selectedDiagnostic.secondsSinceLastSeen < 3600
                            ? `${Math.floor(selectedDiagnostic.secondsSinceLastSeen / 60)} minutes`
                            : `${Math.floor(selectedDiagnostic.secondsSinceLastSeen / 3600)} hours`
                      }
                    </p>
                  </div>
                </div>
              </div>

              {/* Diagnostic Tests */}
              <div className="neu-card p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold text-[#3d4468] flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg neu-raised flex items-center justify-center">
                      <Activity className="w-4 h-4 text-[#6c7293]" />
                    </div>
                    Diagnostic Tests
                  </h2>
                  <button
                    onClick={runDiagnosticTests}
                    disabled={runningTests}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl font-medium transition-all ${runningTests
                        ? 'bg-[#edf0f4] text-[#9499b7]/70 cursor-not-allowed'
                        : 'neu-accent-teal text-[#FFFDF7] hover:scale-105'
                      }`}
                  >
                    {runningTests ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Running...
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" />
                        Run Tests
                      </>
                    )}
                  </button>
                </div>

                <div className="space-y-2">
                  {selectedDiagnostic.tests.map((test) => (
                    <div
                      key={test.id}
                      className={`p-4 rounded-xl transition-all neu-flat`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          {getStatusIcon(test.status)}
                          <div>
                            <span className="font-medium text-[#3d4468]">{test.name}</span>
                            {test.details && (
                              <p className="text-xs text-[#9499b7]">{test.details}</p>
                            )}
                          </div>
                        </div>
                        <span className={`text-sm font-mono ${test.status === 'passed' ? 'text-[#3d4468]' :
                            test.status === 'failed' ? 'text-[#cc0000]' :
                              test.status === 'running' ? 'text-[#6c7293]' :
                                'text-[#9499b7]/70'
                          }`}>
                          {test.result || '-'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Test Summary */}
                <div className="mt-4 grid grid-cols-3 gap-2">
                  <div className="p-3 rounded-xl neu-flat text-center">
                    <p className="text-2xl font-bold text-[#6c7293]">
                      {selectedDiagnostic.tests.filter(t => t.status === 'passed').length}
                    </p>
                    <p className="text-xs text-[#6c7293]">Passed</p>
                  </div>
                  <div className="p-3 rounded-xl neu-flat text-center">
                    <p className="text-2xl font-bold text-[#cc0000]">
                      {selectedDiagnostic.tests.filter(t => t.status === 'failed').length}
                    </p>
                    <p className="text-xs text-[#cc0000]">Failed</p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#edf0f4] text-center">
                    <p className="text-2xl font-bold text-[#6c7293]">
                      {selectedDiagnostic.tests.filter(t => t.status === 'pending').length}
                    </p>
                    <p className="text-xs text-[#6c7293]">Pending</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column - Message Log */}
            <div className="neu-card p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-[#3d4468] flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-[#edf0f4] border border-[#bec3cf] flex items-center justify-center">
                    <MessageSquare className="w-4 h-4 text-[#6c7293]" />
                  </div>
                  Recent MQTT Messages
                </h2>
                <span className="text-xs text-[#9499b7]">Last 20 messages</span>
              </div>

              <div className="space-y-2 max-h-[600px] overflow-y-auto">
                {selectedDiagnostic.messages.length === 0 ? (
                  <div className="text-center py-8 text-[#9499b7]/70">
                    <MessageSquare className="w-12 h-12 mx-auto mb-2 opacity-50" />
                    <p>No messages received yet</p>
                  </div>
                ) : (
                  selectedDiagnostic.messages.map((msg) => (
                    <div
                      key={msg.id}
                      className="p-3 rounded-xl bg-[#edf0f4] hover:border-gray-200 transition-all"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono bg-[#edf0f4] text-[#6c7293] px-2 py-0.5 rounded">
                            #{msg.id}
                          </span>
                          <span className="text-xs text-[#9499b7]">
                            {new Date(msg.received_at).toLocaleString()}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => copyToClipboard(msg.payload_raw, msg.id)}
                            className="p-1 rounded hover:bg-[#bec3cf] text-[#9499b7]/70 hover:text-[#6c7293]"
                            title="Copy payload"
                          >
                            {copiedId === msg.id ? (
                              <Check className="w-4 h-4 text-[#3d4468]" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            onClick={() => toggleMessageExpand(msg.id)}
                            className="p-1 rounded hover:bg-[#bec3cf] text-[#9499b7]/70 hover:text-[#6c7293]"
                          >
                            {expandedMessages.has(msg.id) ? (
                              <ChevronUp className="w-4 h-4" />
                            ) : (
                              <ChevronDown className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>
                      <div className="text-xs text-[#9499b7] mb-1">
                        Topic: <span className="font-mono">{msg.topic}</span>
                      </div>
                      {expandedMessages.has(msg.id) && (
                        <pre className="mt-2 p-2 rounded bg-gray-900 text-green-400 text-xs overflow-x-auto max-h-40">
                          {(() => {
                            try {
                              return JSON.stringify(JSON.parse(msg.payload_raw), null, 2);
                            } catch {
                              return msg.payload_raw;
                            }
                          })()}
                        </pre>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* Fault Reporting Section */}
        <div className="neu-card p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-[#3d4468] flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg neu-raised flex items-center justify-center">
                <AlertTriangle className="w-4 h-4 text-[#cc0000]" />
              </div>
              Potential Issues
            </h2>
          </div>

          <div className="space-y-3">
            {diagnostics.map(diag => {
              const issues: { severity: 'warning' | 'error'; message: string }[] = [];

              if (!diag.isOnline) {
                issues.push({
                  severity: 'error',
                  message: `${diag.name} (${diag.gateway_id}) is OFFLINE - no data received in over 60 seconds`
                });
              }

              if (diag.isOnline && diag.messageRate < 0.5) {
                issues.push({
                  severity: 'warning',
                  message: `${diag.name} has low message rate (${diag.messageRate.toFixed(2)}/min)`
                });
              }

              if (diag.secondsSinceLastSeen > 300 && diag.secondsSinceLastSeen !== Infinity) {
                issues.push({
                  severity: 'warning',
                  message: `${diag.name} hasn't sent data in ${Math.floor(diag.secondsSinceLastSeen / 60)} minutes`
                });
              }

              return issues.map((issue, idx) => (
                <div
                  key={`${diag.gateway_id}-${idx}`}
                  className={`p-4 rounded-xl flex items-start gap-3 neu-flat`}
                >
                  <AlertTriangle className={`w-5 h-5 flex-shrink-0 ${issue.severity === 'error' ? 'text-[#cc0000]' : 'text-[#6c7293]'
                    }`} />
                  <div>
                    <p className={`font-medium ${issue.severity === 'error' ? 'text-[#cc0000]' : 'text-[#6c7293]'
                      }`}>
                      {issue.severity === 'error' ? 'Error' : 'Warning'}
                    </p>
                    <p className="text-sm text-[#6c7293]">{issue.message}</p>
                  </div>
                </div>
              ));
            })}
            {diagnostics.every(d => d.isOnline && d.messageRate >= 0.5) && (
              <div className="p-4 rounded-xl neu-flat flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-[#3d4468] flex-shrink-0" />
                <div>
                  <p className="font-medium text-[#6c7293]">All Systems Operational</p>
                  <p className="text-sm text-[#6c7293]">All districts are online and transmitting data normally.</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
