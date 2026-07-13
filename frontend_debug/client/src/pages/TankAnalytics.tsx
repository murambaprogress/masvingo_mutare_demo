import { useEffect, useMemo, useState } from "react";
import Layout from "@/components/Layout";
import HydroTwinChat from "@/components/HydroTwinChat";
import * as api from "@/lib/api";
import type { AiAnalysisType, AiForecastReport, AiTankForecast } from "@/lib/api";
import {
  AlertTriangle, BrainCircuit, CheckCircle2, Clock3, Database, Droplets,
  Gauge, Loader2, RefreshCw, ShieldCheck, Sparkles, TrendingDown, TrendingUp,
} from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip,
  XAxis, YAxis,
} from "recharts";
import { toast } from "sonner";

const PRESETS: Array<{
  type: AiAnalysisType;
  title: string;
  description: string;
  historyDays: number;
  icon: typeof BrainCircuit;
}> = [
  {
    type: "operational_outlook",
    title: "24-hour operational outlook",
    description: "Reviews current levels and 6, 12 and 24-hour projections across all tanks.",
    historyDays: 7,
    icon: BrainCircuit,
  },
  {
    type: "depletion_risk",
    title: "Depletion risk review",
    description: "Prioritises falling trends and projected crossings of the 30% critical level.",
    historyDays: 14,
    icon: TrendingDown,
  },
  {
    type: "data_quality",
    title: "Data quality assessment",
    description: "Checks sparse, stale and low-confidence telemetry before using predictions.",
    historyDays: 30,
    icon: Database,
  },
];

const severityClass: Record<string, string> = {
  critical: "bg-red-100 text-red-700 border-red-200",
  high: "bg-orange-100 text-orange-700 border-orange-200",
  medium: "bg-amber-100 text-amber-700 border-amber-200",
  low: "bg-emerald-100 text-emerald-700 border-emerald-200",
};

function pct(value?: number) {
  return typeof value === "number" ? `${value.toFixed(1)}%` : "—";
}

function TankForecastCard({ tank }: { tank: AiTankForecast }) {
  const trendIcon = tank.trend === "falling"
    ? <TrendingDown className="w-4 h-4 text-red-500" />
    : tank.trend === "rising"
      ? <TrendingUp className="w-4 h-4 text-emerald-500" />
      : <Gauge className="w-4 h-4 text-slate-500" />;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-bold text-[#3d4468]">{tank.tank}</h3>
          <p className="text-[11px] text-slate-400 mt-1">{tank.data_points} hourly points · {tank.latest_timestamp || "No reading"}</p>
        </div>
        <div className="flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold uppercase text-slate-600">
          {trendIcon}{tank.status === "ok" ? tank.trend : "No data"}
        </div>
      </div>
      {tank.status === "ok" ? (
        <>
          <div className="grid grid-cols-4 gap-2 mt-4">
            <div className="rounded-xl bg-[#eef1f5] p-2.5"><span className="block text-[10px] text-slate-500">Current</span><b className="text-sm text-[#3d4468]">{pct(tank.current_level_percent)}</b></div>
            {tank.forecasts.map((forecast) => (
              <div key={forecast.horizon_hours} className="rounded-xl bg-[#eef1f5] p-2.5">
                <span className="block text-[10px] text-slate-500">+{forecast.horizon_hours} hours</span>
                <b className="text-sm text-[#3d4468]">{pct(forecast.level_percent)}</b>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between mt-3 text-[11px] text-slate-500">
            <span>Confidence {pct(tank.confidence_percent)}</span>
            <span>Baseline error ±{tank.baseline_rmse_percent?.toFixed(1) || "0.0"}%</span>
          </div>
        </>
      ) : <p className="mt-4 text-sm text-amber-700">No usable calibrated readings in this analysis window.</p>}
    </div>
  );
}

export default function TankAnalytics() {
  const [analysisType, setAnalysisType] = useState<AiAnalysisType>("operational_outlook");
  const [report, setReport] = useState<AiForecastReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [model, setModel] = useState("qwen2:7b");
  const [error, setError] = useState<string | null>(null);

  const selectedPreset = PRESETS.find((item) => item.type === analysisType) || PRESETS[0];

  const runAnalysis = async (type: AiAnalysisType, force = false) => {
    const preset = PRESETS.find((item) => item.type === type) || PRESETS[0];
    setAnalysisType(type);
    setLoading(true);
    setError(null);
    try {
      const result = await api.generateAiForecastReport(type, preset.historyDays, force);
      setReport(result);
      setModel(result.ai.model);
      if (result.ai.available) toast.success(`${preset.title} generated`);
      else toast.warning("Forecast generated, but the Qwen2 narrative is unavailable");
    } catch (err) {
      const message = err instanceof Error ? err.message : "AI analysis failed";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api.getAiStatus().then((status) => setModel(status.model)).catch(() => undefined);
    runAnalysis("operational_outlook", false);
    // Run once when the authenticated page mounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const validTanks = report?.forecast.tanks.filter((tank) => tank.status === "ok") || [];
  const kpis = useMemo(() => {
    const average = validTanks.length
      ? validTanks.reduce((sum, tank) => sum + (tank.current_level_percent || 0), 0) / validTanks.length
      : 0;
    return {
      average,
      falling: validTanks.filter((tank) => tank.trend === "falling").length,
      critical: validTanks.filter((tank) => tank.projected_critical_hours !== null && (tank.projected_critical_hours || Infinity) <= 24).length,
      lowConfidence: validTanks.filter((tank) => (tank.confidence_percent || 0) < 60).length,
    };
  }, [validTanks]);

  const chartData = validTanks.map((tank) => ({
    tank: tank.tank,
    Current: tank.current_level_percent,
    "6h": tank.forecasts.find((item) => item.horizon_hours === 6)?.level_percent,
    "12h": tank.forecasts.find((item) => item.horizon_hours === 12)?.level_percent,
    "24h": tank.forecasts.find((item) => item.horizon_hours === 24)?.level_percent,
  }));

  const aiReport = report?.ai.report;

  return (
    <Layout title="HydroTwin AI" breadcrumb="Data Management / HydroTwin AI">
      <div className="max-w-[1500px] mx-auto space-y-5">
        <section className="rounded-3xl overflow-hidden bg-gradient-to-br from-[#25304b] via-[#354363] to-[#1d7467] text-white shadow-xl">
          <div className="p-6 md:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-start gap-4">
              <div className="w-14 h-14 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center"><Sparkles className="w-7 h-7 text-emerald-300" /></div>
              <div><p className="text-emerald-300 text-[11px] font-bold tracking-[0.16em]">LOCAL WATER INTELLIGENCE</p><h1 className="text-3xl font-bold mt-1">HydroTwin AI</h1><p className="text-white/65 text-sm mt-2 max-w-2xl">Focused forecasts and predictive analytics grounded only in calibrated Masvingo tank telemetry. No open chat and no general-purpose prompts.</p></div>
            </div>
            <div className="flex items-center gap-3 bg-black/15 border border-white/10 rounded-2xl px-4 py-3"><span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_0_5px_rgba(52,211,153,.12)]" /><div><b className="block text-sm">{model}</b><span className="block text-[11px] text-white/55">Ollama · private localhost runtime</span></div></div>
          </div>
        </section>

        <section className="grid md:grid-cols-3 gap-3">
          {PRESETS.map((preset) => {
            const Icon = preset.icon;
            const active = analysisType === preset.type;
            return <button key={preset.type} disabled={loading} onClick={() => runAnalysis(preset.type, false)} className={`text-left rounded-2xl p-4 border transition-all ${active ? "bg-[#3d4468] border-[#3d4468] text-white shadow-lg" : "bg-white border-slate-200 text-[#3d4468] hover:border-emerald-400"}`}>
              <div className="flex items-center gap-3"><div className={`w-10 h-10 rounded-xl flex items-center justify-center ${active ? "bg-white/10" : "bg-emerald-50"}`}><Icon className={`w-5 h-5 ${active ? "text-emerald-300" : "text-emerald-600"}`} /></div><div><b className="text-sm">{preset.title}</b><span className={`block text-[11px] mt-0.5 ${active ? "text-white/55" : "text-slate-400"}`}>{preset.historyDays}-day database window</span></div></div>
              <p className={`text-xs leading-5 mt-3 ${active ? "text-white/65" : "text-slate-500"}`}>{preset.description}</p>
            </button>;
          })}
        </section>

        {error && <div className="rounded-2xl border border-red-200 bg-red-50 text-red-700 px-5 py-4 flex items-center gap-3"><AlertTriangle className="w-5 h-5" />{error}</div>}
        {loading && <div className="rounded-2xl border border-slate-200 bg-white p-8 flex items-center justify-center gap-4"><Loader2 className="w-7 h-7 animate-spin text-emerald-600" /><div><b className="block text-[#3d4468]">Generating {selectedPreset.title.toLowerCase()}</b><span className="text-xs text-slate-500">Reading database trends and running the local Qwen2 model. Cold starts can take about 90 seconds.</span></div></div>}

        {report && !loading && <>
          <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap gap-2 text-[11px] text-slate-500"><span className="bg-white border rounded-full px-3 py-1.5"><Clock3 className="inline w-3 h-3 mr-1" />{new Date(report.forecast.generated_at).toLocaleString()}</span><span className="bg-white border rounded-full px-3 py-1.5"><Database className="inline w-3 h-3 mr-1" />{report.forecast.history_days}-day database window</span>{report.cached && <span className="bg-blue-50 text-blue-700 border border-blue-100 rounded-full px-3 py-1.5">Cached result</span>}</div><button onClick={() => runAnalysis(analysisType, true)} className="inline-flex items-center gap-2 rounded-xl bg-[#3d4468] px-4 py-2 text-xs font-bold text-white"><RefreshCw className="w-3.5 h-3.5" />Refresh from database</button></div>

          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              ["Average current level", pct(kpis.average), `${validTanks.length} tanks analysed`, Droplets],
              ["Falling trends", String(kpis.falling), "Hourly baseline direction", TrendingDown],
              ["Critical within 24h", String(kpis.critical), "Projected below 30%", AlertTriangle],
              ["Low-confidence assets", String(kpis.lowConfidence), "Requires data review", ShieldCheck],
            ].map(([label, value, note, Icon]: any) => <div key={label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between"><span className="text-xs text-slate-500">{label}</span><Icon className="w-4 h-4 text-emerald-600" /></div><b className="block text-2xl text-[#3d4468] mt-2">{value}</b><small className="text-[11px] text-slate-400">{note}</small></div>)}
          </section>

          <section className="grid xl:grid-cols-[1.2fr_.8fr] gap-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between mb-4"><div><p className="text-[10px] font-bold tracking-widest text-emerald-600">DATABASE-GROUNDED BASELINE</p><h2 className="font-bold text-[#3d4468] mt-1">Forecast comparison</h2></div><span className="text-[11px] rounded-full bg-amber-50 text-amber-700 px-3 py-1">Advisory only</span></div><div className="h-[320px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ebf0" /><XAxis dataKey="tank" tick={{ fontSize: 11 }} /><YAxis domain={[0, 100]} tickFormatter={(value) => `${value}%`} tick={{ fontSize: 11 }} /><Tooltip formatter={(value: number) => `${Number(value).toFixed(1)}%`} /><Legend /><Bar dataKey="Current" fill="#3d4468" radius={[4,4,0,0]} /><Bar dataKey="6h" fill="#14b88a" radius={[4,4,0,0]} /><Bar dataKey="12h" fill="#4f92d1" radius={[4,4,0,0]} /><Bar dataKey="24h" fill="#f2ae43" radius={[4,4,0,0]} /></BarChart></ResponsiveContainer></div></div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><div><p className="text-[10px] font-bold tracking-widest text-violet-600">QWEN2 GROUNDED REPORT</p><h2 className="font-bold text-[#3d4468] mt-1">{report.analysis_label}</h2></div>{report.ai.available ? <CheckCircle2 className="w-5 h-5 text-emerald-500" /> : <AlertTriangle className="w-5 h-5 text-amber-500" />}</div>{aiReport ? <div className="mt-5 space-y-4 text-sm leading-6 text-slate-600"><div><b className="block text-[#3d4468] mb-1">Summary</b>{aiReport.summary}</div><div><b className="block text-[#3d4468] mb-1">System outlook</b>{aiReport.system_outlook}</div>{aiReport.data_quality_notes.length > 0 && <div><b className="block text-[#3d4468] mb-2">Data quality notes</b>{aiReport.data_quality_notes.map((note, index) => <div key={index} className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2 mb-2 text-xs">{note}</div>)}</div>}</div> : <p className="mt-5 text-sm text-amber-700">{report.ai.error || "Qwen2 narrative is unavailable. The numerical forecasts remain visible."}</p>}</div>
          </section>

          <section className="grid lg:grid-cols-2 gap-4">
            <div className="space-y-3">{report.forecast.tanks.map((tank) => <TankForecastCard key={tank.tank} tank={tank} />)}</div>
            <div className="space-y-4"><div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-bold text-[#3d4468]">AI-identified risks</h2><div className="mt-3 space-y-2">{aiReport?.risks.length ? aiReport.risks.map((risk, index) => <div key={index} className="rounded-xl border border-slate-100 bg-slate-50 p-3"><div className="flex items-center gap-2"><span className={`text-[9px] uppercase font-bold px-2 py-0.5 rounded-full border ${severityClass[risk.severity] || severityClass.medium}`}>{risk.severity}</span><b className="text-xs text-[#3d4468]">{risk.tank || "System"}</b></div><p className="text-xs text-slate-600 mt-2">{risk.finding}</p><p className="text-[10px] text-slate-400 mt-1">Evidence: {risk.evidence}</p></div>) : <p className="text-xs text-slate-500">No Qwen2 risk findings available.</p>}</div></div><div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-bold text-[#3d4468]">Recommended review actions</h2><div className="mt-3 space-y-2">{aiReport?.recommended_actions.length ? aiReport.recommended_actions.map((action, index) => <div key={index} className="rounded-xl border border-slate-100 bg-slate-50 p-3"><b className="text-xs text-[#3d4468]">{action.priority} · {action.tank || "System"}</b><p className="text-xs text-slate-600 mt-1">{action.action}</p><p className="text-[10px] text-slate-400 mt-1">{action.reason}</p></div>) : <p className="text-xs text-slate-500">No AI-assisted actions available.</p>}</div></div></div>
          </section>
        </>}
      </div>
      <HydroTwinChat />
    </Layout>
  );
}
