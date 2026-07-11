/**
 * Operations — layout aligned with masvingoproposal.space-z.ai
 */

import { useState, useEffect, useCallback, useMemo } from "react";
import Layout from "@/components/Layout";
import { useProposalTanks, useTankReadings } from "@/hooks/useApi";
import { getTankReadingsRaw } from "@/lib/api";
import { getLevelStyle, TIME_RANGES } from "@/lib/telemetryUtils";
import type { ProposalTank } from "@/data/mockData";
import { WaterTank } from "@/components/charts";
import {
  Loader2,
  Activity,
  LineChart,
  Wifi,
  WifiOff,
  Clock,
} from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  LineChart as RechartsLine,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";

const SENDING_GRACE_MS = 30 * 60 * 1000;
const formatVolOp = (v: number) => `${(v / 1000).toFixed(2)} ML`;
const formatLastSeen = (iso: string) =>
  new Date(iso).toLocaleString([], {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
const isSendingNow = (iso: string, nowMs: number) => {
  const lastSeenMs = new Date(iso).getTime();
  if (!Number.isFinite(lastSeenMs)) return false;
  return nowMs - lastSeenMs <= SENDING_GRACE_MS;
};

export default function Operations() {
  const { tanks, loading } = useProposalTanks();
  const [selectedTank, setSelectedTank] = useState<ProposalTank | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [chartTankId, setChartTankId] = useState("");
  const [chartHours, setChartHours] = useState(168);
  const [chartData, setChartData] = useState<{ date: string; level: number }[]>([]);
  const [chartLoading, setChartLoading] = useState(false);
  const [chartTankName, setChartTankName] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());

  const { readings, loading: detailLoading } = useTankReadings(selectedTank?.id ?? null, 168);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 5_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (tanks.length > 0 && !chartTankId) {
      setChartTankId(tanks[0].id);
      setChartTankName(tanks[0].name);
    }
  }, [tanks, chartTankId]);

  const loadChart = useCallback(async () => {
    if (!chartTankId) return;
    setChartLoading(true);
    try {
      const raw = await getTankReadingsRaw(chartTankId, chartHours);
      setChartData(
        raw.map((r) => ({
          date: new Date(r.timestamp).toLocaleDateString("en-US", { month: "short", day: "numeric", hour: chartHours <= 24 ? "2-digit" : undefined, minute: chartHours <= 24 ? "2-digit" : undefined }),
          level: r.waterLevel,
        }))
      );
      const t = tanks.find((x) => x.id === chartTankId);
      if (t) setChartTankName(t.name);
    } finally {
      setChartLoading(false);
    }
  }, [chartTankId, chartHours, tanks]);

  useEffect(() => {
    loadChart();
  }, [loadChart]);

  const miniChartData = useMemo(
    () => readings.slice(-12).map((r) => ({
      time: new Date(r.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      level: r.levelPercent,
    })),
    [readings]
  );

  const openDetail = (tank: ProposalTank) => {
    setSelectedTank(tank);
    setSheetOpen(true);
  };

  const selectedTankIsSending = selectedTank ? isSendingNow(selectedTank.lastCommunication, nowMs) : false;

  return (
    <Layout title="Operations" breadcrumb="Monitor all tanks and their status">
      <div className="space-y-4">
        {/* Page header (matches proposal inner header) */}
        <div className="flex items-center gap-3">
          <Activity className="size-6 text-[#cc0000]" />
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-[#3d4468]">Tank Operations</h2>
            <p className="text-sm text-[#9499b7]">
              Monitor all {tanks.length} water tanks · Click a row for details
            </p>
          </div>
        </div>

        {/* Water Level History chart */}
        <div className="neu-card p-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
            <div className="flex items-center gap-2">
              <LineChart className="h-4 w-4 text-[#9499b7]" />
              <h3 className="text-xs font-semibold text-[#6c7293] uppercase tracking-wider">Water Level History</h3>
            </div>
            <div className="flex items-center gap-2 sm:ml-auto flex-wrap">
              <select
                value={chartTankId}
                onChange={(e) => setChartTankId(e.target.value)}
                className="w-[140px] h-7 text-xs px-2 rounded-xl neu-raised text-[#3d4468] outline-none"
              >
                {tanks.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              <div className="flex items-center gap-1">
                {TIME_RANGES.map((r) => (
                  <button
                    key={r.label}
                    onClick={() => setChartHours(r.hours)}
                    className={`text-[11px] px-2 py-0.5 h-6 rounded-lg font-medium transition-all ${
                      chartHours === r.hours ? "neu-pressed neu-accent-blue text-[#FFFDF7]" : "neu-raised text-[#6c7293]"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {chartLoading ? (
            <div className="h-[260px] flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#cc0000]" />
            </div>
          ) : chartData.length === 0 ? (
            <div className="h-[260px] flex items-center justify-center text-sm text-[#9499b7]">No data available</div>
          ) : (
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <RechartsLine data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} stroke="#bec3cf" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#9499b7" }} interval="preserveStartEnd" />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#9499b7" }} tickFormatter={(v) => `${v}%`} width={38} />
                  <Tooltip
                    formatter={(v: number) => [`${v}%`, `${chartTankName} Level`]}
                    contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #bec3cf", background: "#e0e5ec" }}
                  />
                  <ReferenceLine y={30} stroke="#ef4444" strokeDasharray="6 4" label={{ value: "Critical", position: "insideTopRight", fill: "#ef4444", fontSize: 10 }} />
                  <ReferenceLine y={60} stroke="#f59e0b" strokeDasharray="6 4" label={{ value: "Warning", position: "insideTopRight", fill: "#f59e0b", fontSize: 10 }} />
                  <Line type="monotone" dataKey="level" stroke="#0ea5e9" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                </RechartsLine>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Tank table */}
        <div className="neu-card overflow-x-auto p-0">
          {loading ? (
            <div className="p-8 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto text-[#cc0000]" /></div>
          ) : (
            <table className="w-full table-fixed text-left border-collapse min-w-[860px]">
              <colgroup>
                <col className="w-[34%]" />
                <col className="w-[17%]" />
                <col className="w-[17%]" />
                <col className="w-[17%]" />
                <col className="w-[15%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-[#bec3cf]/40">
                  <th className="px-6 py-4 text-[11px] font-bold text-[#6c7293] uppercase tracking-wider">Tank Name</th>
                  <th className="px-5 py-4 text-[11px] font-bold text-[#6c7293] uppercase tracking-wider text-center">Level</th>
                  <th className="px-5 py-4 text-[11px] font-bold text-[#6c7293] uppercase tracking-wider text-right">Volume</th>
                  <th className="px-5 py-4 text-[11px] font-bold text-[#6c7293] uppercase tracking-wider text-center">Status</th>
                  <th className="px-5 py-4 text-[11px] font-bold text-[#6c7293] uppercase tracking-wider text-center">Alerts</th>
                </tr>
              </thead>
              <tbody>
                {tanks.map((tank) => {
                  const style = getLevelStyle(tank.currentLevel);
                  const vol = tank.latestReading?.volume ?? Math.round((tank.currentLevel / 100) * tank.capacity);
                  const tankIsSending = isSendingNow(tank.lastCommunication, nowMs);
                  return (
                    <tr
                      key={tank.id}
                      onClick={() => openDetail(tank)}
                      className={`border-b border-[#bec3cf]/20 hover:bg-[#edf0f4]/50 cursor-pointer transition-colors ${
                        !tankIsSending ? "opacity-75" : ""
                      }`}
                    >
                      <td className="px-6 py-4">
                        <div className={`text-sm font-semibold ${tankIsSending ? "text-[#3d4468]" : "text-[#9499b7]/80"}`}>{tank.name}</div>
                        <div className="mt-1 text-xs text-[#9499b7]">{tank.location}</div>
                      </td>
                      <td className="px-5 py-4 text-center">
                        <div className="flex flex-col items-center gap-2">
                          <span className={`text-base font-bold tabular-nums ${tankIsSending ? style.text : "text-[#9499b7]/60"}`}>
                            {tankIsSending ? `${tank.currentLevel.toFixed(1)}%` : "OFFLINE"}
                          </span>
                          <div className="w-24 max-w-full bg-[#edf0f4] h-1.5 rounded-full overflow-hidden">
                            <div className={`h-full ${tankIsSending ? style.bar : "bg-gray-300"}`} style={{ width: `${tankIsSending ? tank.currentLevel : 0}%` }} />
                          </div>
                        </div>
                      </td>
                      <td className={`px-5 py-4 text-right text-sm font-semibold tabular-nums ${tankIsSending ? "text-[#3d4468]" : "text-[#9499b7]/60"}`}>
                        {tankIsSending ? formatVolOp(vol) : "OFFLINE"}
                      </td>
                      <td className="px-5 py-4 text-center">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs capitalize ${tankIsSending ? "status-online" : "status-offline"}`}>
                          {tankIsSending ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                          {tankIsSending ? "online" : "offline"}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-center">
                        {tankIsSending && tank.activeAlerts > 0 ? (
                          <span className="inline-flex min-w-7 justify-center px-2.5 py-1 rounded-full bg-[#cc0000]/10 text-[#cc0000] text-xs font-bold">{tank.activeAlerts}</span>
                        ) : (
                          <span className="text-[#9499b7] text-sm">0</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Detail sheet */}
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent className="sm:max-w-lg bg-[#e0e5ec] border-l border-[#bec3cf]/50 p-6 overflow-y-auto">
            {selectedTank && (
              <div className="space-y-6">
                <SheetHeader>
                  <SheetTitle className="text-[#3d4468] flex items-center gap-2">
                    <Activity className="w-5 h-5 text-[#cc0000]" />
                    {selectedTank.name}
                  </SheetTitle>
                </SheetHeader>

                <div className="flex items-center gap-2 flex-wrap">
                  <span className={selectedTankIsSending ? "status-online" : "status-offline"}>
                    {selectedTankIsSending ? "online" : "offline"}
                  </span>
                  <span className="text-xs text-[#9499b7]">
                    Last seen: {formatLastSeen(selectedTank.lastCommunication)}
                  </span>
                </div>

                {/* Animated Tank visual representation */}
                <div className="flex justify-center py-2">
                  <WaterTank
                    level={selectedTank.currentLevel}
                    deviceName={selectedTank.name}
                    title="Volume"
                    capacity={selectedTank.capacity}
                    volumeLabel={formatVolOp(selectedTank.latestReading?.volume ?? Math.round((selectedTank.currentLevel / 100) * selectedTank.capacity))}
                    status={selectedTankIsSending ? "online" : "offline"}
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-end justify-between">
                    <span className="text-sm text-[#9499b7]">Current Level</span>
                    <span className={`text-2xl font-bold tabular-nums ${selectedTankIsSending ? getLevelStyle(selectedTank.currentLevel).text : "text-gray-500"}`}>
                      {selectedTankIsSending ? `${selectedTank.currentLevel.toFixed(1)}%` : "OFFLINE"}
                    </span>
                  </div>
                  <div className="w-full bg-[#edf0f4] h-3 rounded-full overflow-hidden neu-pressed">
                    <div className={`h-full ${selectedTankIsSending ? getLevelStyle(selectedTank.currentLevel).bar : "bg-gray-300"}`} style={{ width: `${selectedTankIsSending ? selectedTank.currentLevel : 0}%` }} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="neu-card p-4">
                    <div className="text-xs text-[#9499b7] mb-1">Capacity</div>
                    <div className="text-lg font-semibold tabular-nums text-[#3d4468]">{formatVolOp(selectedTank.capacity)}</div>
                  </div>
                  <div className="neu-card p-4">
                    <div className="text-xs text-[#9499b7] mb-1">Current Volume</div>
                    <div className={`text-lg font-semibold tabular-nums ${selectedTankIsSending ? "text-[#3d4468]" : "text-gray-400"}`}>
                      {selectedTankIsSending ? formatVolOp(selectedTank.latestReading?.volume ?? Math.round((selectedTank.currentLevel / 100) * selectedTank.capacity)) : "OFFLINE"}
                    </div>
                  </div>
                  <div className="neu-card p-4">
                    <div className="text-xs text-[#9499b7] mb-1 flex items-center gap-1"><Clock className="w-3 h-3" /> Last Seen</div>
                    <div className="text-sm font-semibold text-[#3d4468] leading-snug">{formatLastSeen(selectedTank.lastCommunication)}</div>
                  </div>
                  <div className="neu-card p-4">
                    <div className="text-xs text-[#9499b7] mb-1 flex items-center gap-1">
                      {selectedTankIsSending ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                      Sending Status
                    </div>
                    <div className={`text-lg font-semibold ${selectedTankIsSending ? "text-emerald-600" : "text-[#cc0000]"}`}>
                      {selectedTankIsSending ? "Sending" : "Not Sending"}
                    </div>
                  </div>
                </div>

                <div className="neu-card p-4">
                  <h4 className="font-bold text-[#3d4468] text-sm mb-3">Recent Level Trend</h4>
                  {detailLoading ? (
                    <div className="h-32 flex items-center justify-center"><Loader2 className="w-5 h-5 animate-spin text-[#cc0000]" /></div>
                  ) : miniChartData.length > 0 ? (
                    <div className="h-32">
                      <ResponsiveContainer width="100%" height="100%">
                        <RechartsLine data={miniChartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(188,195,207,0.3)" />
                          <XAxis dataKey="time" tick={{ fontSize: 9, fill: "#9499b7" }} />
                          <YAxis domain={[0, 100]} tick={{ fontSize: 9, fill: "#9499b7" }} />
                          <Tooltip contentStyle={{ background: "#e0e5ec", borderRadius: 8, fontSize: 10 }} />
                          <Line type="monotone" dataKey="level" stroke="#3d4468" strokeWidth={2} dot={false} />
                        </RechartsLine>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <p className="text-xs text-[#9499b7] text-center py-8">No historical readings</p>
                  )}
                </div>
              </div>
            )}
          </SheetContent>
        </Sheet>
      </div>
    </Layout>
  );
}
