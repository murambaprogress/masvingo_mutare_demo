/**
 * Reports — layout aligned with masvingoproposal.space-z.ai
 */

import { useState, useCallback, useRef } from "react";
import Layout from "@/components/Layout";
import { useReportsData } from "@/hooks/useApi";
import type { GeneratedReportData } from "@/data/mockData";
import { REPORT_DATE_PRESETS, TANK_COLORS, formatCurrency, formatVolumeM3 } from "@/lib/telemetryUtils";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import * as XLSX from "xlsx";
import {
  Activity,
  BarChart2,
  DollarSign,
  Eye,
  FileText,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  TrendingUp,
  AlertTriangle,
  Shield,
  Waves,
  TrendingDown,
  Download,
} from "lucide-react";
import { toast } from "sonner";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  ReferenceLine,
  Legend,
  PieChart,
  Pie,
} from "recharts";

function formatCustomReportDate(iso: string | undefined): string {
  if (!iso) return "—";
  if (iso.includes(",") && isNaN(Number(iso))) return iso;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const day = d.getDate();
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const month = months[d.getMonth()];
  const year = d.getFullYear();
  return `${day.toString().padStart(2, '0')} ${month},${year}`;
}

type ReportCategory = "operational" | "executive" | "financial";
const MASVINGO_REPORT_TANKS = new Set(["Mucheke", "Chesvingo", "Runyararo", "Rujeko A", "Rujeko B"]);
const MASVINGO_REPORT_GATEWAYS = ["9YA123F0TFZ69A7T", "AZ805X1845U5C7DL"];

const formatML = (m3: number | undefined, decimals = 2) => formatVolumeM3(m3 ?? 0, decimals);

function isMasvingoReportAlert(alert: GeneratedReportData["alerts"][number]) {
  const tankName = String(alert.tankName || "");
  if (tankName.toUpperCase().startsWith("LORAWAN_")) return false;
  return MASVINGO_REPORT_TANKS.has(tankName) || MASVINGO_REPORT_GATEWAYS.some((gateway) => tankName.includes(gateway));
}

function getDistrictName(tankName: string): string {
  const cleanName = String(tankName || "");
  const g1 = "9YA123F0TFZ69A7T";
  const g2 = "AZ805X1845U5C7DL";
  
  let gatewayId = "";
  if (cleanName.includes(g1)) {
    gatewayId = g1;
  } else if (cleanName.includes(g2)) {
    gatewayId = g2;
  }
  
  if (gatewayId) {
    try {
      const stored = localStorage.getItem("hydrocloud_gateway_names");
      if (stored) {
        const customNames = JSON.parse(stored);
        if (customNames[gatewayId]) {
          return customNames[gatewayId];
        }
      }
    } catch (e) {}
    
    if (gatewayId === g1) return "Mucheke District";
    if (gatewayId === g2) return "Rujeko District";
  }
  
  return cleanName;
}

function sanitizeMasvingoReportData(data: GeneratedReportData): GeneratedReportData {
  const alerts = (data.alerts || []).filter(isMasvingoReportAlert);
  const criticalCount = alerts.filter((alert) => alert.severity === "critical").length;
  return {
    ...data,
    alerts,
    summary: {
      ...data.summary,
      totalAlerts: alerts.length,
      criticalCount,
    },
  };
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportDocumentStyles() {
  return Array.from(document.querySelectorAll("style"))
    .map((style) => style.textContent || "")
    .join("\n");
}

function reportExportHtml(title: string, reportHtml: string) {
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>
    ${exportDocumentStyles()}
    html, body { margin: 0; padding: 0; background: #e0e5ec; color: #3d4468; font-family: Arial, sans-serif; }
    body { padding: 20px; }
    table { border-collapse: collapse; width: 100%; }
    th, td { border-color: #bec3cf; }
    svg { max-width: 100%; }
    .recharts-wrapper, .recharts-surface { overflow: visible !important; }
    .animate-fade-in, .animate-fade-in-up, .hover-lift { animation: none !important; transform: none !important; }
  </style>
</head>
<body>
  ${reportHtml}
</body>
</html>`;
}

function sanitizeCanvasClone(doc: Document) {
  const unsupportedColor = /oklch|lab|lch|color-mix/i;
  doc.querySelectorAll("style").forEach((style) => {
    if (style.textContent && unsupportedColor.test(style.textContent)) {
      style.textContent = style.textContent
        .replace(/oklch\([^)]+\)/gi, "#3d4468")
        .replace(/color-mix\([^)]+\)/gi, "#e0e5ec")
        .replace(/(?<!o)lch\([^)]+\)/gi, "#3d4468")
        .replace(/lab\([^)]+\)/gi, "#3d4468");
    }
  });

  doc.querySelectorAll<HTMLElement>(".animate-fade-in, .animate-fade-in-up, .hover-lift").forEach((el) => {
    el.style.animation = "none";
    el.style.transform = "none";
  });

  doc.querySelectorAll<HTMLElement>("[class*='backdrop-blur'], [style*='backdrop-filter'], [style*='filter']").forEach((el) => {
    el.style.backdropFilter = "none";
    el.style.setProperty("-webkit-backdrop-filter", "none");
    el.style.filter = "none";
  });

  doc.querySelectorAll<HTMLElement>("[class*='overflow-y-auto'], [class*='max-h-']").forEach((el) => {
    el.style.maxHeight = "none";
    el.style.overflow = "visible";
  });

  doc.querySelectorAll<HTMLElement>(".pdf-export-root, .pdf-export-root *").forEach((el) => {
    el.style.textShadow = "none";
    el.style.letterSpacing = "0";
    el.style.lineHeight = "1.35";
  });

  doc.querySelectorAll<HTMLElement>(".pdf-export-root .truncate").forEach((el) => {
    el.style.overflow = "visible";
    el.style.textOverflow = "clip";
    el.style.whiteSpace = "normal";
  });

  doc.querySelectorAll<HTMLElement>(".pdf-export-root table, .pdf-export-root th, .pdf-export-root td").forEach((el) => {
    el.style.overflow = "visible";
    el.style.whiteSpace = "normal";
    el.style.wordBreak = "normal";
  });

  doc.querySelectorAll<HTMLElement>(".pdf-export-root .text-\\[\\#9499b7\\], .pdf-export-root .text-\\[\\#6c7293\\]").forEach((el) => {
    el.style.color = "#3d4468";
  });

  doc.body.style.background = "#e0e5ec";
}

function createPdfExportTarget(source: HTMLElement) {
  const wrapper = document.createElement("div");
  wrapper.style.position = "fixed";
  wrapper.style.left = "-10000px";
  wrapper.style.top = "0";
  wrapper.style.width = "1120px";
  wrapper.style.padding = "24px";
  wrapper.style.boxSizing = "border-box";
  wrapper.style.background = "#e0e5ec";
  wrapper.style.color = "#3d4468";
  wrapper.style.zIndex = "-1";
  wrapper.className = "pdf-export-root";

  const style = document.createElement("style");
  style.textContent = `
    .pdf-export-root, .pdf-export-root * {
      box-sizing: border-box !important;
      letter-spacing: 0 !important;
      text-shadow: none !important;
      line-height: 1.35 !important;
    }
    .pdf-export-root .truncate {
      overflow: visible !important;
      text-overflow: clip !important;
      white-space: normal !important;
    }
    .pdf-export-root table {
      table-layout: auto !important;
      border-collapse: collapse !important;
    }
    .pdf-export-root th,
    .pdf-export-root td {
      overflow: visible !important;
      white-space: normal !important;
      word-break: normal !important;
      vertical-align: top !important;
    }
    .pdf-export-root .text-\\[\\#9499b7\\],
    .pdf-export-root .text-\\[\\#6c7293\\] {
      color: #3d4468 !important;
    }
    .pdf-export-root .text-\\[\\#FFFDF7\\],
    .pdf-export-root .text-white {
      color: #fffdf7 !important;
    }
    .pdf-export-root svg text {
      fill: #3d4468 !important;
    }
    .pdf-export-root [data-export-card] {
      min-height: 140px !important;
      overflow: visible !important;
    }
    .pdf-export-root [data-export-card] [data-export-card-text] {
      color: #fffdf7 !important;
      white-space: normal !important;
      overflow: visible !important;
      text-overflow: clip !important;
    }
    .pdf-export-root [data-export-card] [data-export-sub] {
      color: #27304f !important;
      background: rgba(255, 253, 247, 0.92) !important;
      max-width: 150px !important;
      white-space: normal !important;
      overflow: visible !important;
      text-overflow: clip !important;
    }
    .pdf-export-root [data-export-badge="severity"] {
      min-width: 82px !important;
      justify-content: center !important;
      overflow: visible !important;
      white-space: nowrap !important;
      text-overflow: clip !important;
    }
    .pdf-export-root [data-severity="critical"] {
      color: #991b1b !important;
      background: #fee2e2 !important;
    }
    .pdf-export-root [data-severity="warning"] {
      color: #92400e !important;
      background: #fef3c7 !important;
    }
    .pdf-export-root [data-severity="info"] {
      color: #1d4ed8 !important;
      background: #dbeafe !important;
    }
  `;

  const clone = source.cloneNode(true) as HTMLElement;
  clone.style.width = "100%";
  clone.style.maxWidth = "none";
  clone.style.margin = "0 auto";
  clone.style.background = "#e0e5ec";
  clone.style.color = "#3d4468";
  clone.querySelectorAll<HTMLElement>("[class*='overflow-y-auto'], [class*='max-h-']").forEach((el) => {
    el.style.maxHeight = "none";
    el.style.overflow = "visible";
  });
  clone.querySelectorAll<HTMLElement>("[class*='backdrop-blur'], [style*='backdrop-filter'], [style*='filter']").forEach((el) => {
    el.style.backdropFilter = "none";
    el.style.setProperty("-webkit-backdrop-filter", "none");
    el.style.filter = "none";
  });

  wrapper.appendChild(style);
  wrapper.appendChild(clone);
  document.body.appendChild(wrapper);
  return wrapper;
}

function addCanvasToPdfPages(canvas: HTMLCanvasElement, pdf: jsPDF) {
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 10;
  const contentWidth = pageWidth - margin * 2;
  const contentHeight = pageHeight - margin * 2;
  const pxPerMm = canvas.width / contentWidth;
  const pageCanvasHeight = Math.floor(contentHeight * pxPerMm);
  const pageCanvas = document.createElement("canvas");
  const pageCtx = pageCanvas.getContext("2d");

  if (!pageCtx) throw new Error("Unable to prepare PDF page canvas");

  pageCanvas.width = canvas.width;
  let sourceY = 0;
  let pageIndex = 0;

  while (sourceY < canvas.height) {
    const sliceHeight = Math.min(pageCanvasHeight, canvas.height - sourceY);
    pageCanvas.height = sliceHeight;
    pageCtx.fillStyle = "#e0e5ec";
    pageCtx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
    pageCtx.drawImage(canvas, 0, sourceY, canvas.width, sliceHeight, 0, 0, canvas.width, sliceHeight);

    if (pageIndex > 0) pdf.addPage();
    pdf.setFillColor(224, 229, 236);
    pdf.rect(0, 0, pageWidth, pageHeight, "F");
    const imgHeightMm = sliceHeight / pxPerMm;
    pdf.addImage(pageCanvas.toDataURL("image/png"), "PNG", margin, margin, contentWidth, imgHeightMm);

    sourceY += sliceHeight;
    pageIndex += 1;
  }
}

function openPrintPdf(title: string, reportHtml: string) {
  const printWindow = window.open("", "_blank", "noopener,noreferrer,width=1100,height=800");
  if (!printWindow) {
    toast.error("Allow popups to export the PDF");
    return;
  }

  printWindow.document.open();
  printWindow.document.write(reportExportHtml(title, reportHtml));
  printWindow.document.close();
  printWindow.onload = () => {
    printWindow.focus();
    printWindow.print();
  };
}

const CATEGORY_CONFIG: Record<ReportCategory, { label: string; icon: typeof Activity; color: string; description: string; disabled?: boolean }> = {
  operational: {
    label: "Operational",
    icon: Activity,
    color: "bg-emerald-500",
    description: "Detailed report with per-tank breakdowns, trend analysis, and complete alert history for the selected period.",
  },
  executive: {
    label: "Executive",
    icon: BarChart2,
    color: "bg-blue-500",
    description: "High-level summary with system health score, key insights, and trend highlights for management review.",
  },
  financial: {
    label: "Financial",
    icon: DollarSign,
    color: "bg-[#8f96aa]",
    description: "Financial reports are coming soon.",
    disabled: true,
  },
};

function defaultDates() {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 30);
  return {
    start: start.toISOString().split("T")[0],
    end: end.toISOString().split("T")[0],
  };
}

export default function Reports() {
  const [activeTab, setActiveTab] = useState<ReportCategory>("operational");
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState<Partial<Record<ReportCategory, GeneratedReportData>>>({});
  const dates = defaultDates();
  const [startDate, setStartDate] = useState(dates.start);
  const [endDate, setEndDate] = useState(dates.end);

  const { reports, loading: reportsLoading, refetch, generate, restore } = useReportsData();

  const handleGenerate = useCallback(async () => {
    if (CATEGORY_CONFIG[activeTab].disabled) {
      toast.info(`${CATEGORY_CONFIG[activeTab].label} reports are coming soon`);
      return;
    }
    if (!startDate || !endDate) {
      toast.error("Please select both start and end dates");
      return;
    }
    setGenerating(true);
    try {
      const result = await generate({ category: activeTab, startDate, endDate });
      setGenerated((prev) => ({ ...prev, [activeTab]: result }));
      toast.success(`${CATEGORY_CONFIG[activeTab].label} report generated`);
    } catch {
      toast.error("Failed to generate report");
    } finally {
      setGenerating(false);
    }
  }, [activeTab, startDate, endDate, generate]);

  const handleViewReport = useCallback(async (report: (typeof reports)[number]) => {
    const reportCategory = report.category;
    const savedStart = (report.startDate || startDate).split("T")[0];
    const savedEnd = (report.endDate || endDate).split("T")[0];

    setActiveTab(reportCategory);
    setStartDate(savedStart);
    setEndDate(savedEnd);

    if (report.reportData) {
      setGenerated((prev) => ({ ...prev, [reportCategory]: report.reportData }));
      toast.success("Report opened");
      return;
    }

    setGenerating(true);
    try {
      const result = await restore({ category: reportCategory, startDate: savedStart, endDate: savedEnd });
      setGenerated((prev) => ({ ...prev, [reportCategory]: result }));
      toast.success("Report restored from saved dates");
    } catch {
      toast.error("Failed to open report");
    } finally {
      setGenerating(false);
    }
  }, [endDate, reports, restore, startDate]);

  const applyPreset = (days: number) => {
    const end = new Date();
    const start = new Date(end);
    start.setDate(start.getDate() - days);
    setStartDate(start.toISOString().split("T")[0]);
    setEndDate(end.toISOString().split("T")[0]);
  };

  const currentReport = generated[activeTab];
  const cfg = CATEGORY_CONFIG[activeTab];

  return (
    <Layout title="Reports" breadcrumb="Generate and view reports">
      <div className="space-y-4">
        {/* Category tabs */}
        <div className="flex items-center gap-2 flex-wrap">
          {(Object.keys(CATEGORY_CONFIG) as ReportCategory[]).map((cat) => {
            const c = CATEGORY_CONFIG[cat];
            const Icon = c.icon;
            const disabled = c.disabled;
            return (
              <button
                key={cat}
                onClick={() => disabled ? toast.info(`${c.label} reports are coming soon`) : setActiveTab(cat)}
                disabled={disabled}
                title={disabled ? `${c.label} reports are coming soon` : c.label}
                className={`text-xs gap-1.5 px-3 py-2 h-10 rounded-xl font-bold transition-all flex items-center ${
                  disabled
                    ? "neu-raised text-[#8f96aa] bg-[#d2d6df] cursor-not-allowed opacity-70"
                    : activeTab === cat
                    ? `${c.color} text-white shadow-md`
                    : "neu-raised text-[#6c7293] hover:text-[#3d4468]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {c.label}
                {disabled && <span className="text-[10px] font-semibold">Coming soon</span>}
              </button>
            );
          })}
        </div>

        {/* Date range + Generate */}
        <div className="neu-card p-4 mb-2">
          <div className="flex flex-col sm:flex-row items-start sm:items-end gap-3">
            <div className="flex-1 w-full">
              <label className="text-xs text-[#9499b7] mb-1.5 block">Date Range</label>
              <div className="flex items-center gap-2 flex-wrap">
                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} max={endDate} className="h-9 text-sm px-3 rounded-xl neu-input text-[#3d4468] outline-none" />
                <span className="text-[#9499b7] text-sm">to</span>
                <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} max={new Date().toISOString().split("T")[0]} className="h-9 text-sm px-3 rounded-xl neu-input text-[#3d4468] outline-none" />
              </div>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0 flex-wrap">
              {REPORT_DATE_PRESETS.map((p) => (
                <button key={p.days} onClick={() => applyPreset(p.days)} className="h-9 text-xs px-3 rounded-xl neu-raised text-[#6c7293] hover:text-[#3d4468] font-medium">
                  {p.label}
                </button>
              ))}
              <button
                onClick={handleGenerate}
                disabled={generating || CATEGORY_CONFIG[activeTab].disabled}
                className="h-9 px-4 rounded-xl neu-btn neu-accent-blue text-[#FFFDF7] text-sm font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
                Generate
              </button>
            </div>
          </div>
        </div>

        {/* Report preview or empty state */}
        {generating ? (
          <div className="neu-card p-12 flex items-center justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-[#cc0000]" />
          </div>
        ) : currentReport ? (
          <ReportPreview data={currentReport} category={activeTab} />
        ) : (
          <div className="neu-card p-10 text-center">
            <div className={`w-12 h-12 rounded-xl ${cfg.color} flex items-center justify-center mx-auto mb-4`}>
              <cfg.icon className="h-6 w-6 text-white" />
            </div>
            <h3 className="text-lg font-bold text-[#3d4468] mb-2">Generate an {cfg.label} Report</h3>
            <p className="text-sm text-[#9499b7] max-w-md mx-auto">{cfg.description}</p>
          </div>
        )}

        {/* Previous Reports */}
        {reports.length > 0 && (
          <div className="neu-card mt-6">
            <div className="p-4 border-b border-[#bec3cf]/30 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[#3d4468]">Previous Reports</h3>
                <p className="text-xs text-[#9499b7]">{reports.length} report(s) generated</p>
              </div>
              <button onClick={() => refetch()} className="w-8 h-8 rounded-lg neu-raised flex items-center justify-center text-[#6c7293] hover:text-[#3d4468]">
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="overflow-x-auto max-h-60 overflow-y-auto">
              <table className="w-full text-left min-w-[500px]">
                <thead>
                  <tr className="border-b border-[#bec3cf]/30">
                    <th className="p-3 text-xs font-bold text-[#6c7293]">Report</th>
                    <th className="p-3 text-xs font-bold text-[#6c7293]">Category</th>
                    <th className="p-3 text-xs font-bold text-[#6c7293]">Period</th>
                    <th className="p-3 text-xs font-bold text-[#6c7293]">Generated</th>
                    <th className="p-3 text-xs font-bold text-[#6c7293]">Status</th>
                    <th className="p-3 text-xs font-bold text-[#6c7293] text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {reportsLoading ? (
                    <tr><td colSpan={6} className="p-4 text-center"><Loader2 className="w-5 h-5 animate-spin mx-auto text-[#cc0000]" /></td></tr>
                  ) : (
                    reports.map((r) => {
                      const catCfg = CATEGORY_CONFIG[r.category];
                      const CatIcon = catCfg.icon;
                      const reportDisabled = catCfg.disabled;
                      return (
                        <tr key={r.id} className="border-b border-[#bec3cf]/20 hover:bg-[#edf0f4]/40">
                          <td className="p-3 text-xs font-medium text-[#3d4468] max-w-[240px] truncate">{r.title ?? r.name}</td>
                          <td className="p-3">
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#edf0f4] text-[#6c7293] capitalize">
                              <CatIcon className="h-3 w-3" />{r.category}
                            </span>
                          </td>
                          <td className="p-3 text-xs text-[#9499b7]">
                            {r.startDate && r.endDate
                              ? `${formatCustomReportDate(r.startDate)} — ${formatCustomReportDate(r.endDate)}`
                              : r.dateRange}
                          </td>
                          <td className="p-3 text-xs text-[#9499b7]">{formatCustomReportDate(r.generatedAt)}</td>
                          <td className="p-3 text-xs text-emerald-600 font-medium capitalize">{r.status === "Ready" ? "completed" : r.status.toLowerCase()}</td>
                          <td className="p-3 text-right">
                            <button
                              onClick={() => reportDisabled ? toast.info(`${catCfg.label} reports are coming soon`) : handleViewReport(r)}
                              disabled={reportDisabled}
                              title={reportDisabled ? `${catCfg.label} reports are coming soon` : "View report"}
                              className={`h-8 px-3 rounded-lg neu-raised text-xs font-bold inline-flex items-center gap-1.5 ${
                                reportDisabled
                                  ? "text-[#8f96aa] cursor-not-allowed opacity-60"
                                  : "text-[#6c7293] hover:text-[#3d4468]"
                              }`}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              {reportDisabled ? "Soon" : "View"}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}

function ReportPreview({ data, category }: { data: GeneratedReportData; category: ReportCategory }) {
  const reportRef = useRef<HTMLDivElement>(null);
  const sanitizedData = sanitizeMasvingoReportData(data);
  const { summary, tankStats, alerts, chartTrend, perTankFinancial } = sanitizedData;
  const best = [...tankStats].sort((a, b) => b.avgLevel - a.avgLevel)[0];
  const worst = [...tankStats].sort((a, b) => a.avgLevel - b.avgLevel)[0];
  const mostAlerts = [...tankStats].sort((a, b) => b.alertCount - a.alertCount)[0];

  const preparedChartTrend = chartTrend || [];
  const reportTitle = `${CATEGORY_CONFIG[category].label} Report`;
  const fileStem = `${category}-report-${new Date().toISOString().slice(0, 10)}`;

  const handleDownloadPdf = async () => {
    if (!reportRef.current) return;
    const reportHtml = reportRef.current.outerHTML;
    let exportTarget: HTMLDivElement | null = null;
    try {
      toast.info("Preparing PDF...");
      exportTarget = createPdfExportTarget(reportRef.current);
      const canvas = await html2canvas(exportTarget, {
        scale: 2,
        backgroundColor: "#e0e5ec",
        useCORS: true,
        logging: false,
        width: exportTarget.scrollWidth,
        height: exportTarget.scrollHeight,
        windowWidth: 1120,
        windowHeight: exportTarget.scrollHeight,
        onclone: sanitizeCanvasClone,
      });
      const pdf = new jsPDF("p", "mm", "a4");
      addCanvasToPdfPages(canvas, pdf);
      pdf.save(`${fileStem}.pdf`);
      toast.success("PDF downloaded");
    } catch (error) {
      console.error(error);
      toast.info("Opening print view. Choose Save as PDF.");
      openPrintPdf(reportTitle, reportHtml);
    } finally {
      exportTarget?.remove();
    }
  };

  const handleDownloadExcel = () => {
    if (!reportRef.current) return;
    try {
      const html = reportExportHtml(reportTitle, reportRef.current.outerHTML);
      const blob = new Blob([`\ufeff${html}`], { type: "application/vnd.ms-excel;charset=utf-8" });
      downloadBlob(blob, `${fileStem}.xls`);
      toast.success("Excel downloaded");
    } catch (error) {
      console.error(error);
      try {
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(
          workbook,
          XLSX.utils.json_to_sheet([
            {
              report: reportTitle,
              totalTanks: summary.totalTanks,
              onlineTanks: summary.onlineTanks,
              averageLevelPct: summary.avgLevel,
              totalVolumeML: Number((summary.totalVolume / 1000).toFixed(3)),
              totalAlerts: summary.totalAlerts,
              criticalAlerts: summary.criticalCount,
              daysInPeriod: summary.daysInPeriod,
              uptimePct: summary.uptimePct ?? "",
              healthScore: summary.healthScore ?? "",
              totalRevenue: summary.totalRevenue ?? "",
              totalOpsCost: summary.totalOpsCost ?? "",
              netContribution: summary.netContribution ?? "",
            },
          ]),
          "Summary"
        );
        XLSX.utils.book_append_sheet(
          workbook,
          XLSX.utils.json_to_sheet(
            tankStats.map((t) => ({
              tank: t.name,
              averageLevelPct: t.avgLevel,
              currentLevelPct: t.currentLevel,
              minLevelPct: t.minLevel,
              maxLevelPct: t.maxLevel,
              averageVolumeML: Number((t.avgVolume / 1000).toFixed(3)),
              distributedML: Number((t.distributedM3 / 1000).toFixed(3)),
              uptimePct: t.uptimePct,
              alertCount: t.alertCount,
            }))
          ),
          "Tank Statistics"
        );
        XLSX.writeFile(workbook, `${fileStem}.xlsx`);
        toast.success("Excel downloaded");
      } catch (fallbackError) {
        console.error(fallbackError);
        toast.error("Failed to export Excel");
      }
    }
  };

  const exportToolbar = (
    <div className="flex items-center justify-end gap-2">
      <button
        onClick={handleDownloadPdf}
        className="h-9 px-3 rounded-xl neu-raised text-[#6c7293] hover:text-[#3d4468] text-xs font-bold flex items-center gap-1.5"
      >
        <Download className="h-3.5 w-3.5" />
        PDF
      </button>
      <button
        onClick={handleDownloadExcel}
        className="h-9 px-3 rounded-xl neu-raised text-[#6c7293] hover:text-[#3d4468] text-xs font-bold flex items-center gap-1.5"
      >
        <FileSpreadsheet className="h-3.5 w-3.5" />
        Excel
      </button>
    </div>
  );

  if (category === "operational") {
    const summaryCards = [
      {
        label: "Average Level",
        value: `${summary.avgLevel}%`,
        sub: `of ${summary.totalTanks} tanks`,
        icon: TrendingUp,
        gradient: "from-emerald-500 to-[#1e824c]",
        decoration: TrendingUp
      },
      {
        label: "Total Volume",
        value: formatML(summary.totalVolume),
        sub: `over ${summary.daysInPeriod} days`,
        icon: Activity,
        gradient: "from-blue-600 to-blue-800",
        decoration: Activity
      },
      {
        label: "Total Alerts",
        value: String(summary.totalAlerts),
        sub: `${summary.criticalCount} critical`,
        icon: AlertTriangle,
        gradient: "from-red-600 to-red-800",
        decoration: AlertTriangle
      },
      {
        label: "System Uptime",
        value: `${summary.uptimePct ?? 77.8}%`,
        sub: `${summary.onlineTanks}/${summary.totalTanks} online`,
        icon: BarChart2,
        gradient: "from-violet-500 to-violet-700",
        decoration: BarChart2
      }
    ];

    return (
      <div className="space-y-4 animate-fade-in">
        {exportToolbar}
        <div ref={reportRef} className="space-y-4">
        {/* KPI Cards Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {summaryCards.map((s) => (
            <div key={s.label} data-export-card className={`bg-gradient-to-br ${s.gradient} rounded-2xl p-5 relative overflow-hidden group hover:scale-[1.02] transition-transform duration-300 animate-fade-in-up hover-lift`}>
              <s.decoration className="w-16 h-16 text-[#FFFDF7]/10 absolute -right-2 -top-2 rotate-12 pointer-events-none" />
              <div className="absolute bottom-0 left-0 right-0 h-12 opacity-20 pointer-events-none">
                <svg viewBox="0 0 400 100" className="w-full h-full" preserveAspectRatio="none">
                  <path d="M0,50 C100,80 200,20 400,50 L400,100 L0,100 Z" fill="white" />
                </svg>
              </div>
              <div className="relative z-10">
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center backdrop-blur-sm flex-shrink-0">
                    <s.icon className="w-5 h-5 text-[#FFFDF7]" />
                  </div>
                  {s.sub && (
                    <span data-export-sub className="text-[10px] font-semibold px-2.5 py-1 rounded-full flex-shrink-0 bg-white/20 text-[#FFFDF7]">
                      {s.sub}
                    </span>
                  )}
                </div>
                <p data-export-card-text className="text-2xl font-bold text-[#FFFDF7] mb-1 truncate">{s.value}</p>
                <p data-export-card-text className="text-[#FFFDF7]/85 text-xs font-medium truncate">{s.label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Water Level Trend (Avg / Min / Max) Chart */}
        <div className="neu-card p-4">
          <h4 className="text-sm font-semibold text-[#3d4468] mb-1">
            Water Level Trend (Avg / Min / Max)
          </h4>
          <p className="text-xs text-[#9499b7] mb-3">Daily aggregated levels across all tanks</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={preparedChartTrend} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#bec3cf" opacity={0.3} />
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#9499b7" }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "#9499b7" }} />
                <Tooltip contentStyle={{ borderRadius: 12, background: "#e0e5ec", fontSize: 11, border: "none", boxShadow: "5px 5px 10px #b8b9be, -5px -5px 10px #ffffff" }} />
                <Legend verticalAlign="top" height={36} iconType="circle" wrapperStyle={{ fontSize: 11 }} />
                <ReferenceLine y={30} stroke="#ef4444" strokeDasharray="4 4" strokeWidth={1.5} label={{ value: 'Critical', fill: '#ef4444', fontSize: 10, position: 'insideBottomLeft', offset: 10 }} />
                <ReferenceLine y={50} stroke="#f59e0b" strokeDasharray="4 4" strokeWidth={1.5} label={{ value: 'Warning', fill: '#f59e0b', fontSize: 10, position: 'insideBottomLeft', offset: 10 }} />
                <Line type="monotone" dataKey="maxLevel" stroke="#3b82f6" strokeWidth={1.5} dot={false} name="Max" />
                <Line type="monotone" dataKey="avgLevel" stroke="#10b981" strokeWidth={2.5} activeDot={{ r: 6 }} name="Average" />
                <Line type="monotone" dataKey="minLevel" stroke="#ef4444" strokeWidth={1.5} dot={false} name="Min" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Two-column layout for Per-Tank Comparison and Average Level by Tank */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Per-Tank Level Comparison */}
          <div className="neu-card p-4">
            <h4 className="text-sm font-semibold text-[#3d4468] mb-1">
              Per-Tank Level Comparison
            </h4>
            <p className="text-xs text-[#9499b7] mb-3">Individual tank trends over the reporting period</p>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={preparedChartTrend} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#bec3cf" opacity={0.3} />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#9499b7" }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "#9499b7" }} />
                  <Tooltip contentStyle={{ borderRadius: 12, background: "#e0e5ec", fontSize: 11, border: "none", boxShadow: "5px 5px 10px #b8b9be, -5px -5px 10px #ffffff" }} />
                  <Legend verticalAlign="top" height={36} iconType="circle" wrapperStyle={{ fontSize: 11 }} />
                  {Object.keys(TANK_COLORS).map((tankName) => (
                    <Line
                      key={tankName}
                      type="monotone"
                      dataKey={tankName}
                      stroke={TANK_COLORS[tankName] || "#6c7293"}
                      strokeWidth={2}
                      dot={false}
                      name={tankName}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Average Level by Tank */}
          <div className="neu-card p-4">
            <h4 className="text-sm font-semibold text-[#3d4468] mb-1">
              Average Level by Tank
            </h4>
            <p className="text-xs text-[#9499b7] mb-3">Comparative average water levels during the period</p>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={tankStats} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#bec3cf" opacity={0.3} horizontal={true} vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#9499b7" }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "#9499b7" }} />
                  <Tooltip contentStyle={{ borderRadius: 12, background: "#e0e5ec", fontSize: 11, border: "none", boxShadow: "5px 5px 10px #b8b9be, -5px -5px 10px #ffffff" }} />
                  <Bar dataKey="avgLevel" radius={[6, 6, 0, 0]} barSize={36} name="Average Level">
                    {tankStats.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={TANK_COLORS[entry.name] || "#10b981"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Detailed Tank Statistics */}
        <div className="neu-card p-4">
          <h4 className="text-sm font-semibold text-[#3d4468] mb-1">Detailed Tank Statistics</h4>
          <p className="text-xs text-[#9499b7] mb-3">Comprehensive per-tank metrics for the reporting period</p>
          <div className="overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-left min-w-[600px]">
              <thead>
                <tr className="border-b border-[#bec3cf]/40">
                  {["Tank", "Avg Level", "Min", "Max", "Avg Volume", "Distributed", "Uptime", "Alerts"].map((h) => (
                    <th key={h} className="p-2 text-xs font-bold text-[#6c7293]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tankStats.map((t) => (
                  <tr key={t.name} className="border-b border-[#bec3cf]/20 hover:bg-[#edf0f4]/40">
                    <td className="p-2 text-xs font-medium text-[#3d4468]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full" style={{ background: TANK_COLORS[t.name] || "#6c7293" }} />
                        {t.name}
                      </span>
                    </td>
                    <td className="p-2 text-xs text-[#3d4468] font-semibold">{t.avgLevel}%</td>
                    <td className="p-2 text-xs text-red-500">{t.minLevel}%</td>
                    <td className="p-2 text-xs text-emerald-600">{t.maxLevel}%</td>
                    <td className="p-2 text-xs">{formatML(t.avgVolume)}</td>
                    <td className="p-2 text-xs">{formatML(t.distributedM3)}</td>
                    <td className="p-2 text-xs">{t.uptimePct}%</td>
                    <td className="p-2 text-xs font-semibold">{t.alertCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Alerts During Period */}
        {alerts.length > 0 && (
          <div className="neu-card p-4">
            <h4 className="text-sm font-semibold text-[#3d4468] mb-1">Alerts During Period</h4>
            <p className="text-xs text-[#9499b7] mb-3">{alerts.length} alert(s) recorded</p>
            <div className="overflow-x-auto max-h-60 overflow-y-auto">
              <table className="w-full text-left min-w-[500px]">
                <thead>
                  <tr className="border-b border-[#bec3cf]/40">
                    <th className="p-2 text-xs font-bold text-[#6c7293]">Severity</th>
                    <th className="p-2 text-xs font-bold text-[#6c7293]">District</th>
                    <th className="p-2 text-xs font-bold text-[#6c7293]">Title</th>
                    <th className="p-2 text-xs font-bold text-[#6c7293]">Date</th>
                    <th className="p-2 text-xs font-bold text-[#6c7293]">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {alerts.map((a) => {
                    const severityColor =
                      a.severity === "critical"
                        ? "text-red-600 bg-red-100"
                        : a.severity === "warning"
                        ? "text-amber-600 bg-amber-100"
                        : "text-blue-600 bg-blue-100";
                    
                    return (
                      <tr key={a.id} className="border-b border-[#bec3cf]/20 hover:bg-[#edf0f4]/40">
                        <td className="p-2 text-xs font-medium">
                          <span data-export-badge="severity" data-severity={a.severity} className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${severityColor}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${a.severity === "critical" ? "bg-red-600" : a.severity === "warning" ? "bg-amber-600" : "bg-blue-600"}`} />
                            {a.severity}
                          </span>
                        </td>
                        <td className="p-2 text-xs text-[#3d4468] font-medium">{getDistrictName(a.tankName)}</td>
                        <td className="p-2 text-xs text-[#3d4468]">{a.title}</td>
                        <td className="p-2 text-xs text-[#9499b7]">{a.createdAt}</td>
                        <td className="p-2 text-xs">
                          <span className={`font-semibold ${a.status === "active" ? "text-red-500" : "text-emerald-500"}`}>
                            {a.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
        </div>
      </div>
    );
  }

  if (category === "executive") {
    const healthScore = summary.healthScore ?? Math.round(0.3 * summary.avgLevel + (summary.onlineTanks / summary.totalTanks) * 30 + Math.max(0, 40 - 10 * summary.criticalCount));
    const avgUptime = tankStats.length > 0 ? (tankStats.reduce((sum, t) => sum + t.uptimePct, 0) / tankStats.length) : 77.8;
    const totalDistributed = tankStats.reduce((sum, t) => sum + t.distributedM3, 0);

    const execCards = [
      {
        label: "System Health",
        value: `${healthScore}/100`,
        sub: healthScore >= 70 ? "Good" : healthScore >= 40 ? "Fair" : "Poor",
        icon: Shield,
        gradient: "from-emerald-500 to-[#1e824c]"
      },
      {
        label: "System Uptime",
        value: `${avgUptime.toFixed(1)}%`,
        sub: `${summary.onlineTanks}/${summary.totalTanks} online`,
        icon: Activity,
        gradient: "from-blue-600 to-blue-800"
      },
      {
        label: "Total Distributed",
        value: formatML(totalDistributed),
        sub: `${summary.daysInPeriod}-day period`,
        icon: Waves,
        gradient: "from-cyan-500 to-cyan-700"
      },
      {
        label: "Active Issues",
        value: String(summary.totalAlerts),
        sub: `${summary.criticalCount} critical`,
        icon: AlertTriangle,
        gradient: summary.criticalCount > 0 ? "from-red-600 to-red-800" : "from-amber-500 to-amber-700"
      }
    ];

    const pieData = [
      { name: "Healthy (>50%)", value: tankStats.filter(e => e.avgLevel > 50).length, fill: "#10b981" },
      { name: "Warning (30-50%)", value: tankStats.filter(e => e.avgLevel >= 30 && e.avgLevel <= 50).length, fill: "#f59e0b" },
      { name: "Critical (<30%)", value: tankStats.filter(e => e.avgLevel < 30).length, fill: "#ef4444" },
    ].filter(e => e.value > 0);

    return (
      <div className="space-y-4 animate-fade-in">
        {exportToolbar}
        <div ref={reportRef} className="space-y-4">
        {/* KPI Cards Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {execCards.map((s) => (
            <div key={s.label} data-export-card className={`bg-gradient-to-br ${s.gradient} rounded-2xl p-5 relative overflow-hidden group hover:scale-[1.02] transition-transform duration-300 animate-fade-in-up hover-lift`}>
              <s.icon className="w-16 h-16 text-[#FFFDF7]/10 absolute -right-2 -top-2 rotate-12 pointer-events-none" />
              <div className="absolute bottom-0 left-0 right-0 h-12 opacity-20 pointer-events-none">
                <svg viewBox="0 0 400 100" className="w-full h-full" preserveAspectRatio="none">
                  <path d="M0,50 C100,80 200,20 400,50 L400,100 L0,100 Z" fill="white" />
                </svg>
              </div>
              <div className="relative z-10">
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center backdrop-blur-sm flex-shrink-0">
                    <s.icon className="w-5 h-5 text-[#FFFDF7]" />
                  </div>
                  {s.sub && (
                    <span data-export-sub className="text-[10px] font-semibold px-2.5 py-1 rounded-full flex-shrink-0 bg-white/20 text-[#FFFDF7]">
                      {s.sub}
                    </span>
                  )}
                </div>
                <p data-export-card-text className="text-2xl font-bold text-[#FFFDF7] mb-1 truncate">{s.value}</p>
                <p data-export-card-text className="text-[#FFFDF7]/85 text-xs font-medium truncate">{s.label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Overall Water Level Trend */}
        <div className="neu-card p-4">
          <h4 className="text-sm font-semibold text-[#3d4468] mb-1">Overall Water Level Trend</h4>
          <p className="text-xs text-[#9499b7] mb-3">System-wide average level over time</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={preparedChartTrend} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#bec3cf" opacity={0.3} />
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#9499b7" }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "#9499b7" }} />
                <Tooltip contentStyle={{ borderRadius: 12, background: "#e0e5ec", fontSize: 11, border: "none" }} />
                <Line type="monotone" dataKey="avgLevel" stroke="#10b981" strokeWidth={2} dot={false} name="Avg Level" />
                <ReferenceLine y={50} stroke="#f59e0b" strokeDasharray="6 3" strokeOpacity={0.3} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Volume by Tank & Tank Health Distribution */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="neu-card p-4">
            <h4 className="text-sm font-semibold text-[#3d4468] mb-1">Volume by Tank</h4>
            <p className="text-xs text-[#9499b7] mb-3">Average volume per tank during period</p>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={tankStats} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#bec3cf" opacity={0.3} />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#9499b7" }} />
                  <YAxis tick={{ fontSize: 10, fill: "#9499b7" }} />
                  <Tooltip contentStyle={{ borderRadius: 12, background: "#e0e5ec", fontSize: 11, border: "none" }} />
                  <Bar dataKey="avgVolume" radius={[4, 4, 0, 0]} barSize={32} name="Avg Volume">
                    {tankStats.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={TANK_COLORS[entry.name] || "#6b7280"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="neu-card p-4">
            <h4 className="text-sm font-semibold text-[#3d4468] mb-1">Tank Health Distribution</h4>
            <p className="text-xs text-[#9499b7] mb-3">Classification by average level</p>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={75}
                    dataKey="value"
                    paddingAngle={3}
                    label={({ name, value }) => `${name}: ${value}`}
                  >
                    {pieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.fill} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend iconSize={8} wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Key Highlights */}
        <div className="neu-card p-4">
          <h4 className="text-sm font-semibold text-[#3d4468] mb-1">Key Highlights</h4>
          <p className="text-xs text-[#9499b7] mb-3">Executive summary of critical insights</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <HighlightCard dot="bg-emerald-500" title="Best Performer" name={best?.name} detail={`Avg ${best?.avgLevel}% · ${formatML(best?.avgVolume)} avg`} />
            <HighlightCard dot="bg-red-500" title="Needs Attention" name={worst?.name} detail={`Avg ${worst?.avgLevel}% · ${worst?.alertCount} alert(s)`} />
            <HighlightCard dot="bg-amber-500" title="Most Alerts" name={mostAlerts?.name} detail={`${mostAlerts?.alertCount} alert(s) during period`} />
          </div>
        </div>
        </div>
      </div>
    );
  }

  if (category === "financial") {
    const totalDistributed = (perTankFinancial || []).reduce((s, t) => s + t.distributedM3, 0);
    const totalRevenue = summary.totalRevenue ?? 0;
    const totalOpsCost = summary.totalOpsCost ?? 0;
    const netContribution = summary.netContribution ?? (totalRevenue - totalOpsCost);
    const ratePer1000M3 = 1500;
    const costPerTankPerDay = Math.round(totalOpsCost / (5 * summary.daysInPeriod));

    const finCards = [
      {
        label: "Est. Revenue",
        value: formatCurrency(totalRevenue),
        sub: `${formatML(totalDistributed)} @ $${ratePer1000M3}/1k m3`,
        icon: DollarSign,
        gradient: "from-emerald-500 to-[#1e824c]"
      },
      {
        label: "Operations Cost",
        value: formatCurrency(totalOpsCost),
        sub: `$${costPerTankPerDay}/tank/day x ${summary.daysInPeriod} days`,
        icon: TrendingDown,
        gradient: "from-red-600 to-red-800"
      },
      {
        label: "Net Contribution",
        value: formatCurrency(netContribution),
        sub: netContribution >= 0 ? "Profitable period" : "Loss period",
        icon: TrendingUp,
        gradient: netContribution >= 0 ? "from-blue-600 to-blue-800" : "from-red-600 to-red-800"
      },
      {
        label: "Billing Period",
        value: `${summary.daysInPeriod} days`,
        sub: `Rate: $${ratePer1000M3} per 1,000 m3`,
        icon: FileText,
        gradient: "from-violet-500 to-violet-700"
      }
    ];

    const distributionData = (perTankFinancial || []).map(e => ({
      name: e.name,
      value: e.distributedM3
    }));

    const breakdownData = [
      { name: "Revenue", value: totalRevenue, fill: "#10b981" },
      { name: "Ops Cost", value: totalOpsCost, fill: "#ef4444" },
      { name: "Net", value: Math.max(0, netContribution), fill: "#6366f1" }
    ];

    return (
      <div className="space-y-4 animate-fade-in">
        {exportToolbar}
        <div ref={reportRef} className="space-y-4">
        {/* KPI Cards Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {finCards.map((s) => (
            <div key={s.label} className={`bg-gradient-to-br ${s.gradient} rounded-2xl p-5 relative overflow-hidden group hover:scale-[1.02] transition-transform duration-300 animate-fade-in-up hover-lift`}>
              <s.icon className="w-16 h-16 text-[#FFFDF7]/10 absolute -right-2 -top-2 rotate-12 pointer-events-none" />
              <div className="absolute bottom-0 left-0 right-0 h-12 opacity-20 pointer-events-none">
                <svg viewBox="0 0 400 100" className="w-full h-full" preserveAspectRatio="none">
                  <path d="M0,50 C100,80 200,20 400,50 L400,100 L0,100 Z" fill="white" />
                </svg>
              </div>
              <div className="relative z-10">
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center backdrop-blur-sm flex-shrink-0">
                    <s.icon className="w-5 h-5 text-[#FFFDF7]" />
                  </div>
                  {s.sub && (
                    <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full flex-shrink-0 bg-white/20 text-[#FFFDF7]">
                      {s.sub}
                    </span>
                  )}
                </div>
                <p className="text-2xl font-bold text-[#FFFDF7] mb-1 truncate">{s.value}</p>
                <p className="text-[#FFFDF7]/85 text-xs font-medium truncate">{s.label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Revenue vs Operations Cost by Tank */}
        <div className="neu-card p-4">
          <h4 className="text-sm font-semibold text-[#3d4468] mb-1">Revenue vs Operations Cost by Tank</h4>
          <p className="text-xs text-[#9499b7] mb-3">Financial performance comparison across tanks</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={(perTankFinancial || []).map(e => ({
                  name: e.name,
                  Revenue: e.estimatedRevenue,
                  "Operations Cost": e.opsCost,
                  "Net Contribution": e.netContribution
                }))}
                margin={{ top: 5, right: 10, left: -15, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#bec3cf" opacity={0.3} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#9499b7" }} />
                <YAxis tick={{ fontSize: 10, fill: "#9499b7" }} tickFormatter={(v) => `$${v}`} />
                <Tooltip contentStyle={{ borderRadius: 12, background: "#e0e5ec", fontSize: 11, border: "none" }} />
                <Legend iconSize={8} wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Revenue" fill="#10b981" radius={[4, 4, 0, 0]} barSize={12} />
                <Bar dataKey="Operations Cost" fill="#ef4444" radius={[4, 4, 0, 0]} barSize={12} />
                <Bar dataKey="Net Contribution" fill="#6366f1" radius={[4, 4, 0, 0]} barSize={12} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Water Distribution Share & Revenue Breakdown */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="neu-card p-4">
            <h4 className="text-sm font-semibold text-[#3d4468] mb-1">Water Distribution Share</h4>
            <p className="text-xs text-[#9499b7] mb-3">Volume distributed per tank</p>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={distributionData}
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={75}
                    dataKey="value"
                    paddingAngle={3}
                  >
                    {distributionData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={TANK_COLORS[entry.name] || "#6b7280"} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: number) => formatML(v)} />
                  <Legend iconSize={8} wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="neu-card p-4">
            <h4 className="text-sm font-semibold text-[#3d4468] mb-1">Revenue Breakdown</h4>
            <p className="text-xs text-[#9499b7] mb-3">Revenue, costs, and net contribution</p>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={breakdownData}
                  layout="vertical"
                  margin={{ top: 5, right: 20, left: 20, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#bec3cf" opacity={0.2} horizontal={false} />
                  <XAxis type="number" tickFormatter={(v) => `$${v}`} tick={{ fontSize: 10 }} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={85} />
                  <Tooltip formatter={(v: number) => formatCurrency(v)} />
                  <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={24}>
                    {breakdownData.map((entry, i) => (
                      <Cell key={i} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Per-Tank Financial Details */}
        <div className="neu-card p-4">
          <h4 className="text-sm font-semibold text-[#3d4468] mb-1">Per-Tank Financial Details</h4>
          <p className="text-xs text-[#9499b7] mb-3">Detailed financial breakdown per tank</p>
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[500px]">
              <thead>
                <tr className="border-b border-[#bec3cf]/40">
                  {["Tank", "Distributed (ML)", "Est. Revenue", "Ops Cost", "Net Contribution", "Margin"].map((h) => (
                    <th key={h} className="p-2 text-xs font-bold text-[#6c7293]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(perTankFinancial || []).map((t) => {
                  const margin = t.estimatedRevenue > 0 ? Math.round((t.netContribution / t.estimatedRevenue) * 1000) / 10 : 0;
                  return (
                    <tr key={t.name} className="border-b border-[#bec3cf]/20 hover:bg-[#edf0f4]/40">
                      <td className="p-2 text-xs font-medium text-[#3d4468]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full" style={{ background: TANK_COLORS[t.name] }} />
                          {t.name}
                        </span>
                      </td>
                      <td className="p-2 text-xs">{formatML(t.distributedM3)}</td>
                      <td className="p-2 text-xs text-emerald-600 font-medium">{formatCurrency(t.estimatedRevenue)}</td>
                      <td className="p-2 text-xs">{formatCurrency(t.opsCost)}</td>
                      <td className={`p-2 text-xs font-medium ${t.netContribution >= 0 ? "text-emerald-600" : "text-red-500"}`}>{formatCurrency(t.netContribution)}</td>
                      <td className="p-2 text-xs">
                        <span className={`inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded-full ${margin >= 0 ? "text-emerald-600 bg-emerald-100" : "text-red-600 bg-red-100"}`}>
                          {margin}%
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {/* TOTAL Row */}
                {(() => {
                  const totalRevenue = summary.totalRevenue ?? 0;
                  const totalOpsCost = summary.totalOpsCost ?? 0;
                  const totalNet = summary.netContribution ?? (totalRevenue - totalOpsCost);
                  const totalMargin = totalRevenue > 0 ? Math.round((totalNet / totalRevenue) * 1000) / 10 : 0;
                  return (
                    <tr className="bg-[#e0e5ec]/30 font-semibold border-t border-[#bec3cf]/40">
                      <td className="p-2 text-xs text-[#3d4468]">TOTAL</td>
                      <td className="p-2 text-xs text-[#3d4468]">{formatML(totalDistributed)}</td>
                      <td className="p-2 text-xs text-emerald-600">{formatCurrency(totalRevenue)}</td>
                      <td className="p-2 text-xs text-red-500">{formatCurrency(totalOpsCost)}</td>
                      <td className={`p-2 text-xs font-semibold ${totalNet >= 0 ? "text-emerald-600" : "text-red-500"}`}>{formatCurrency(totalNet)}</td>
                      <td className="p-2 text-xs">
                        <span className={`inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded-full ${totalMargin >= 0 ? "text-emerald-600 bg-emerald-100" : "text-red-600 bg-red-100"}`}>
                          {totalMargin}%
                        </span>
                      </td>
                    </tr>
                  );
                })()}
              </tbody>
            </table>
          </div>
        </div>
        </div>
      </div>
    );
  }

  return null;
}

function HighlightCard({ dot, title, name, detail }: { dot: string; title: string; name?: string; detail: string }) {
  return (
    <div className="rounded-xl neu-card-sm p-3">
      <div className="flex items-center gap-2 mb-1">
        <div className={`w-2 h-2 rounded-full ${dot}`} />
        <span className="text-xs font-medium text-[#6c7293]">{title}</span>
      </div>
      <p className="text-sm font-bold text-[#3d4468]">{name ?? "—"}</p>
      <p className="text-xs text-[#9499b7]">{detail}</p>
    </div>
  );
}
