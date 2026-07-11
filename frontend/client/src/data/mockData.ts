/**
 * Mock data aligned with https://masvingoproposal.space-z.ai/ API responses
 */

export interface TankReadingPoint {
  id: string;
  tankId: string;
  waterLevel: number;
  volume: number;
  timestamp: string;
}

export interface TankLatestReading {
  id: string;
  tankId: string;
  waterLevel: number;
  volume: number;
  timestamp: string;
}

export interface ProposalTank {
  id: string;
  name: string;
  location: string;
  capacity: number;
  currentLevel: number;
  status: "online" | "offline";
  batteryLevel: number;
  signalStrength: number;
  lastCommunication: string;
  trend: "stable" | "up" | "down";
  activeAlerts: number;
  _count: { alerts: number };
  latestReading?: TankLatestReading;
}

export interface DashboardSummary {
  totalTanks: number;
  onlineTanks: number;
  avgLevel: number;
  totalVolume: number;
  totalCapacity: number;
  fillRate: number;
  activeAlerts: number;
}

export interface DashboardSummaryResponse {
  tanks: ProposalTank[];
  summary: DashboardSummary;
  devices?: any[];
}

export interface AlertItem {
  id: string;
  tankId: string;
  type: string;
  severity: "critical" | "warning" | "info";
  title: string;
  message: string;
  status: "active" | "resolved";
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  tank: { name: string };
}

export interface AlertStats {
  total: number;
  active: number;
  critical: number;
  warning: number;
}

export interface AlertsResponse {
  alerts: AlertItem[];
  stats: AlertStats;
}

export interface AnalyticsTrendPoint {
  time: string;
  avgLevel: number;
  minLevel: number;
  maxLevel: number;
  avgVolume: number;
  readingCount: number;
}

export interface AnalyticsPerTank {
  name: string;
  avgLevel: number;
  currentLevel: number;
  minLevel: number;
  maxLevel: number;
  avgVolume?: number;
}

export interface AnalyticsPerTankTrend {
  time: string;
  name: string;
  avgLevel: number;
}

export interface AnalyticsHourlyPattern {
  hour: string;
  avgLevel: number;
  count: number;
}

export interface AnalyticsTrendsResponse {
  trend: AnalyticsTrendPoint[];
  groupBy: string;
  perTank: AnalyticsPerTank[];
  perTankTrend: AnalyticsPerTankTrend[];
  hourlyPattern: AnalyticsHourlyPattern[];
}

export interface ReportItem {
  id: string;
  title: string;
  type: string;
  category: "operational" | "executive" | "financial";
  startDate: string;
  endDate: string;
  generatedAt: string;
  status: string;
}

export interface ReportTankStat {
  name: string;
  avgLevel: number;
  currentLevel: number;
  minLevel: number;
  maxLevel: number;
  avgVolume: number;
  distributedM3: number;
  uptimePct: number;
  alertCount: number;
}

export interface ReportAlertItem {
  id: string;
  title: string;
  severity: string;
  message: string;
  tankName: string;
  createdAt: string;
  status: string;
}

export interface ReportFinancialItem {
  name: string;
  distributedM3: number;
  estimatedRevenue: number;
  opsCost: number;
  netContribution: number;
}

export interface GeneratedReportData {
  category: "operational" | "executive" | "financial";
  summary: {
    totalTanks: number;
    onlineTanks: number;
    avgLevel: number;
    totalVolume: number;
    totalAlerts: number;
    criticalCount: number;
    daysInPeriod: number;
    healthScore?: number;
    totalRevenue?: number;
    totalOpsCost?: number;
    netContribution?: number;
    uptimePct?: number;
  };
  tankStats: ReportTankStat[];
  alerts: ReportAlertItem[];
  chartTrend: { date: string; avgLevel: number; minLevel: number; maxLevel: number; [key: string]: any }[];
  healthDistribution?: { name: string; value: number; fill: string }[];
  perTankFinancial?: ReportFinancialItem[];
}

export const mockProposalTanks: ProposalTank[] = [
  {
    id: "cmqoxrtyg0001nfaa3j7bh93b",
    name: "Chesvingo",
    location: "Chesvingo Tank, Masvingo",
    capacity: 3000,
    currentLevel: 48.7,
    status: "online",
    batteryLevel: 94.5,
    signalStrength: -58,
    lastCommunication: "2026-06-22T07:23:12.882Z",
    trend: "stable",
    activeAlerts: 1,
    _count: { alerts: 1 },
    latestReading: { id: "r1", tankId: "cmqoxrtyg0001nfaa3j7bh93b", waterLevel: 48.7, volume: 1460.8, timestamp: "2026-06-22T07:11:04.938Z" },
  },
  {
    id: "cmqoxrtyf0000nfaam1uix0y2",
    name: "Mucheke",
    location: "Mucheke Reservoir, Masvingo",
    capacity: 5000,
    currentLevel: 55.6,
    status: "online",
    batteryLevel: 82.4,
    signalStrength: -72,
    lastCommunication: "2026-06-22T06:39:50.940Z",
    trend: "stable",
    activeAlerts: 1,
    _count: { alerts: 1 },
    latestReading: { id: "r2", tankId: "cmqoxrtyf0000nfaam1uix0y2", waterLevel: 55.6, volume: 2780.8, timestamp: "2026-06-22T07:11:04.938Z" },
  },
  {
    id: "cmqoxrtyh0003nfaa4eupt7u2",
    name: "Rujeko A",
    location: "Rujeko A Tank, Masvingo",
    capacity: 2500,
    currentLevel: 51.1,
    status: "online",
    batteryLevel: 83.3,
    signalStrength: -71,
    lastCommunication: "2026-06-22T07:55:07.277Z",
    trend: "stable",
    activeAlerts: 2,
    _count: { alerts: 2 },
    latestReading: { id: "r3", tankId: "cmqoxrtyh0003nfaa4eupt7u2", waterLevel: 51.1, volume: 1277.4, timestamp: "2026-06-22T07:11:04.938Z" },
  },
  {
    id: "cmqoxrtyi0004nfaa4dzmz93d",
    name: "Rujeko B",
    location: "Rujeko B Tank, Masvingo",
    capacity: 2000,
    currentLevel: 61,
    status: "online",
    batteryLevel: 68,
    signalStrength: -72,
    lastCommunication: "2026-06-22T07:17:43.996Z",
    trend: "stable",
    activeAlerts: 0,
    _count: { alerts: 0 },
    latestReading: { id: "r4", tankId: "cmqoxrtyi0004nfaa4dzmz93d", waterLevel: 61, volume: 1219.9, timestamp: "2026-06-22T07:11:04.938Z" },
  },
  {
    id: "cmqoxrtyh0002nfaa829smegf",
    name: "Runyararo",
    location: "Runyararo Reservoir, Masvingo",
    capacity: 4000,
    currentLevel: 57.6,
    status: "online",
    batteryLevel: 77.2,
    signalStrength: -59,
    lastCommunication: "2026-06-22T07:39:20.004Z",
    trend: "stable",
    activeAlerts: 0,
    _count: { alerts: 0 },
    latestReading: { id: "r5", tankId: "cmqoxrtyh0002nfaa829smegf", waterLevel: 57.6, volume: 2303.2, timestamp: "2026-06-22T07:11:04.938Z" },
  },
];

export const mockDashboardSummary: DashboardSummaryResponse = {
  tanks: mockProposalTanks,
  summary: {
    totalTanks: 5,
    onlineTanks: 5,
    avgLevel: 54.8,
    totalVolume: 9043,
    totalCapacity: 16500,
    fillRate: 54.8,
    activeAlerts: 4,
  },
};

export const mockProposalAlerts: AlertItem[] = [
  { id: "cmqoxrwhe0go6nfaav1cuk7va", tankId: "cmqoxrtyh0003nfaa4eupt7u2", type: "low_level", severity: "critical", title: "Critical Low Level", message: "Rujeko A water level below 30%. Immediate refill required.", status: "active", resolvedAt: null, createdAt: "2026-06-22T06:11:08.209Z", updatedAt: "2026-06-22T08:11:08.210Z", tank: { name: "Rujeko A" } },
  { id: "cmqoxrwhe0go8nfaack71hzpn", tankId: "cmqoxrtyg0001nfaa3j7bh93b", type: "low_level", severity: "warning", title: "Low Water Level", message: "Chesvingo tank below 50% capacity.", status: "active", resolvedAt: null, createdAt: "2026-06-22T03:11:08.210Z", updatedAt: "2026-06-22T08:11:08.211Z", tank: { name: "Chesvingo" } },
  { id: "cmqoxrwhf0goanfaajr7y56ns", tankId: "cmqoxrtyf0000nfaam1uix0y2", type: "low_level", severity: "warning", title: "Level Dropping", message: "Mucheke tank level trending downward.", status: "active", resolvedAt: null, createdAt: "2026-06-21T20:11:08.211Z", updatedAt: "2026-06-22T08:11:08.211Z", tank: { name: "Mucheke" } },
  { id: "cmqoxrwhf0gocnfaawjmekv2x", tankId: "cmqoxrtyh0003nfaa4eupt7u2", type: "low_level", severity: "critical", title: "Critical Low Level", message: "Rujeko A at 25%. Emergency refill needed.", status: "active", resolvedAt: null, createdAt: "2026-06-20T08:11:08.211Z", updatedAt: "2026-06-22T08:11:08.212Z", tank: { name: "Rujeko A" } },
  { id: "cmqoxrwhg0goenfaaemheyqio", tankId: "cmqoxrtyh0002nfaa829smegf", type: "low_level", severity: "info", title: "Level Below Average", message: "Runyararo dropped below 60%.", status: "resolved", resolvedAt: "2026-06-20T08:11:08.212Z", createdAt: "2026-06-19T08:11:08.212Z", updatedAt: "2026-06-22T08:11:08.212Z", tank: { name: "Runyararo" } },
  { id: "cmqoxrwhg0gognfaar826mrtg", tankId: "cmqoxrtyi0004nfaa4dzmz93d", type: "low_level", severity: "warning", title: "Low Water Level", message: "Rujeko B below 40%.", status: "resolved", resolvedAt: "2026-06-18T08:11:08.212Z", createdAt: "2026-06-17T08:11:08.212Z", updatedAt: "2026-06-22T08:11:08.213Z", tank: { name: "Rujeko B" } },
  { id: "cmqoxrwhh0goinfaa7e4av4qj", tankId: "cmqoxrtyg0001nfaa3j7bh93b", type: "low_level", severity: "critical", title: "Critical Low Level", message: "Chesvingo at 20%.", status: "resolved", resolvedAt: "2026-06-16T08:11:08.212Z", createdAt: "2026-06-15T08:11:08.212Z", updatedAt: "2026-06-22T08:11:08.213Z", tank: { name: "Chesvingo" } },
  { id: "cmqoxrwhh0goknfaauturxart", tankId: "cmqoxrtyf0000nfaam1uix0y2", type: "device_offline", severity: "warning", title: "Communication Delay", message: "Mucheke tank last communicated 2 hours ago.", status: "resolved", resolvedAt: "2026-06-13T08:11:08.213Z", createdAt: "2026-06-12T08:11:08.213Z", updatedAt: "2026-06-22T08:11:08.213Z", tank: { name: "Mucheke" } },
  { id: "cmqoxrwhh0gomnfaa1cdv00yi", tankId: "cmqoxrtyh0003nfaa4eupt7u2", type: "low_level", severity: "critical", title: "Critical Low Level", message: "Rujeko A at 15%.", status: "resolved", resolvedAt: "2026-06-08T08:11:08.213Z", createdAt: "2026-06-07T08:11:08.213Z", updatedAt: "2026-06-22T08:11:08.214Z", tank: { name: "Rujeko A" } },
  { id: "cmqoxrwhi0goonfaa9tnaebgl", tankId: "cmqoxrtyg0001nfaa3j7bh93b", type: "low_level", severity: "warning", title: "Low Water Level", message: "Chesvingo at 35%.", status: "resolved", resolvedAt: "2026-06-02T08:11:08.214Z", createdAt: "2026-06-01T08:11:08.214Z", updatedAt: "2026-06-22T08:11:08.214Z", tank: { name: "Chesvingo" } },
  { id: "cmqoxrwhj0goqnfaasizfdb8e", tankId: "cmqoxrtyh0002nfaa829smegf", type: "low_level", severity: "info", title: "Refill Complete", message: "Runyararo refilled to 85%.", status: "resolved", resolvedAt: "2026-05-29T08:11:08.214Z", createdAt: "2026-05-28T08:11:08.214Z", updatedAt: "2026-06-22T08:11:08.215Z", tank: { name: "Runyararo" } },
  { id: "cmqoxrwhj0gosnfaa2kex1f1p", tankId: "cmqoxrtyi0004nfaa4dzmz93d", type: "low_level", severity: "warning", title: "Low Water Level", message: "Rujeko B at 30%.", status: "resolved", resolvedAt: "2026-05-24T08:11:08.215Z", createdAt: "2026-05-23T08:11:08.215Z", updatedAt: "2026-06-22T08:11:08.216Z", tank: { name: "Rujeko B" } },
];

export const mockAlertStats: AlertStats = { total: 12, active: 4, critical: 2, warning: 2 };

export const mockAnalyticsTrends: AnalyticsTrendsResponse = {
  trend: [
    { time: "2026-06-19", avgLevel: 55.2, minLevel: 41, maxLevel: 71.8, avgVolume: 1808, readingCount: 40 },
    { time: "2026-06-20", avgLevel: 51.3, minLevel: 34.5, maxLevel: 68.5, avgVolume: 1677.2, readingCount: 120 },
    { time: "2026-06-21", avgLevel: 52.6, minLevel: 31.4, maxLevel: 64.4, avgVolume: 1726.8, readingCount: 120 },
    { time: "2026-06-22", avgLevel: 55.2, minLevel: 48.3, maxLevel: 61.7, avgVolume: 1824.9, readingCount: 40 },
  ],
  groupBy: "daily",
  perTank: [
    { name: "Chesvingo", avgLevel: 53.6, currentLevel: 48.7, minLevel: 48.3, maxLevel: 61.6 },
    { name: "Mucheke", avgLevel: 44, currentLevel: 55.6, minLevel: 31.4, maxLevel: 59.5 },
    { name: "Rujeko A", avgLevel: 47.5, currentLevel: 51.1, minLevel: 39.5, maxLevel: 56.4 },
    { name: "Rujeko B", avgLevel: 54.7, currentLevel: 61, minLevel: 46.8, maxLevel: 64.4 },
    { name: "Runyararo", avgLevel: 64.1, currentLevel: 57.6, minLevel: 57.3, maxLevel: 71.8 },
  ],
  perTankTrend: [
    { time: "2026-06-19", name: "Chesvingo", avgLevel: 60.5 }, { time: "2026-06-20", name: "Chesvingo", avgLevel: 55.7 }, { time: "2026-06-21", name: "Chesvingo", avgLevel: 50.8 }, { time: "2026-06-22", name: "Chesvingo", avgLevel: 48.6 },
    { time: "2026-06-19", name: "Mucheke", avgLevel: 42 }, { time: "2026-06-20", name: "Mucheke", avgLevel: 37.9 }, { time: "2026-06-21", name: "Mucheke", avgLevel: 46.6 }, { time: "2026-06-22", name: "Mucheke", avgLevel: 56.4 },
    { time: "2026-06-19", name: "Rujeko A", avgLevel: 48.9 }, { time: "2026-06-20", name: "Rujeko A", avgLevel: 45 }, { time: "2026-06-21", name: "Rujeko A", avgLevel: 48.2 }, { time: "2026-06-22", name: "Rujeko A", avgLevel: 51.7 },
    { time: "2026-06-19", name: "Rujeko B", avgLevel: 54.2 }, { time: "2026-06-20", name: "Rujeko B", avgLevel: 51.2 }, { time: "2026-06-21", name: "Rujeko B", avgLevel: 56.1 }, { time: "2026-06-22", name: "Rujeko B", avgLevel: 61.3 },
    { time: "2026-06-19", name: "Runyararo", avgLevel: 70.5 }, { time: "2026-06-20", name: "Runyararo", avgLevel: 66.8 }, { time: "2026-06-21", name: "Runyararo", avgLevel: 61.3 }, { time: "2026-06-22", name: "Runyararo", avgLevel: 58.2 },
  ],
  hourlyPattern: [
    { hour: "00:00", avgLevel: 52.6, count: 15 }, { hour: "01:00", avgLevel: 52.2, count: 15 }, { hour: "02:00", avgLevel: 51.9, count: 15 }, { hour: "03:00", avgLevel: 51.5, count: 15 },
    { hour: "04:00", avgLevel: 51.2, count: 15 }, { hour: "05:00", avgLevel: 51.1, count: 15 }, { hour: "06:00", avgLevel: 51, count: 15 }, { hour: "07:00", avgLevel: 51, count: 15 },
    { hour: "08:00", avgLevel: 49.2, count: 10 }, { hour: "09:00", avgLevel: 49.1, count: 10 }, { hour: "10:00", avgLevel: 49.2, count: 10 }, { hour: "11:00", avgLevel: 55.3, count: 10 },
    { hour: "12:00", avgLevel: 55.2, count: 10 }, { hour: "13:00", avgLevel: 55.1, count: 10 }, { hour: "14:00", avgLevel: 54.9, count: 10 }, { hour: "15:00", avgLevel: 54.5, count: 10 },
    { hour: "16:00", avgLevel: 54.9, count: 15 }, { hour: "17:00", avgLevel: 54.6, count: 15 }, { hour: "18:00", avgLevel: 54.4, count: 15 }, { hour: "19:00", avgLevel: 54.1, count: 15 },
    { hour: "20:00", avgLevel: 53.9, count: 15 }, { hour: "21:00", avgLevel: 53.5, count: 15 }, { hour: "22:00", avgLevel: 53.3, count: 15 }, { hour: "23:00", avgLevel: 52.9, count: 15 },
  ],
};

export const mockProposalReports: ReportItem[] = [
  { id: "r-prev-1", title: "Operational Period Report — 5/30/2026 to 6/29/2026", type: "period", category: "operational", startDate: "2026-05-30T00:00:00.000Z", endDate: "2026-06-29T00:00:00.000Z", generatedAt: "2026-06-29T18:00:00.000Z", status: "completed" },
  { id: "r-prev-2", title: "Financial Period Report — 5/23/2026 to 6/22/2026", type: "period", category: "financial", startDate: "2026-05-23T00:00:00.000Z", endDate: "2026-06-22T00:00:00.000Z", generatedAt: "2026-06-22T18:51:10.792Z", status: "completed" },
  { id: "r-prev-3", title: "Executive Period Report — 5/23/2026 to 6/22/2026", type: "period", category: "executive", startDate: "2026-05-23T00:00:00.000Z", endDate: "2026-06-22T00:00:00.000Z", generatedAt: "2026-06-22T18:49:21.131Z", status: "completed" },
  { id: "r-prev-4", title: "Operational Period Report — 5/23/2026 to 6/22/2026", type: "period", category: "operational", startDate: "2026-05-23T00:00:00.000Z", endDate: "2026-06-22T00:00:00.000Z", generatedAt: "2026-06-22T18:47:31.726Z", status: "completed" },
  { id: "r-prev-5", title: "Executive Weekly Report — 6/15/2026 to 6/22/2026", type: "weekly", category: "executive", startDate: "2026-06-15T00:00:00.000Z", endDate: "2026-06-22T00:00:00.000Z", generatedAt: "2026-06-22T09:56:06.945Z", status: "completed" },
  { id: "r-prev-6", title: "Operational Weekly Report — 6/15/2026 to 6/22/2026", type: "weekly", category: "operational", startDate: "2026-06-15T00:00:00.000Z", endDate: "2026-06-22T00:00:00.000Z", generatedAt: "2026-06-22T09:53:09.374Z", status: "completed" },
  { id: "r-prev-7", title: "Custom Water Report — 6/15/2026 to 6/22/2026", type: "custom", category: "operational", startDate: "2026-06-15T00:00:00.000Z", endDate: "2026-06-22T00:00:00.000Z", generatedAt: "2026-06-22T09:29:53.518Z", status: "completed" },
  { id: "r-prev-8", title: "Weekly Water Report — 6/15/2026 to 6/22/2026", type: "weekly", category: "operational", startDate: "2026-06-15T00:00:00.000Z", endDate: "2026-06-22T00:00:00.000Z", generatedAt: "2026-06-22T08:54:07.557Z", status: "completed" },
  { id: "r-prev-9", title: "Daily Water Report — 6/22/2026 to 6/22/2026", type: "daily", category: "operational", startDate: "2026-06-22T00:00:00.000Z", endDate: "2026-06-22T00:00:00.000Z", generatedAt: "2026-06-22T08:54:05.696Z", status: "completed" },
  { id: "r-prev-10", title: "Hourly Water Report — 6/22/2026 to 6/22/2026", type: "hourly", category: "operational", startDate: "2026-06-22T00:00:00.000Z", endDate: "2026-06-22T00:00:00.000Z", generatedAt: "2026-06-22T08:54:02.276Z", status: "completed" },
  { id: "r-prev-11", title: "Quarterly Water Report — 3/24/2026 to 6/22/2026", type: "quarterly", category: "operational", startDate: "2026-03-24T00:00:00.000Z", endDate: "2026-06-22T00:00:00.000Z", generatedAt: "2026-06-22T09:30:10.247Z", status: "completed" },
  { id: "r-prev-12", title: "Monthly Financial Report — 5/01/2026 to 5/31/2026", type: "monthly", category: "financial", startDate: "2026-05-01T00:00:00.000Z", endDate: "2026-05-31T00:00:00.000Z", generatedAt: "2026-05-31T17:00:00.000Z", status: "completed" },
];

const reportTankStats: ReportTankStat[] = [
  { name: "Chesvingo", avgLevel: 57.7, currentLevel: 48.7, minLevel: 40.8, maxLevel: 76.1, avgVolume: 1732, distributedM3: 1057, uptimePct: 77.8, alertCount: 3 },
  { name: "Mucheke", avgLevel: 52.5, currentLevel: 55.6, minLevel: 31.4, maxLevel: 73.9, avgVolume: 2627, distributedM3: 2122, uptimePct: 77.8, alertCount: 2 },
  { name: "Rujeko A", avgLevel: 56.8, currentLevel: 51.1, minLevel: 38.2, maxLevel: 81.3, avgVolume: 1419, distributedM3: 1076, uptimePct: 77.8, alertCount: 3 },
  { name: "Rujeko B", avgLevel: 47.7, currentLevel: 61, minLevel: 22.0, maxLevel: 69.9, avgVolume: 954, distributedM3: 959, uptimePct: 77.8, alertCount: 1 },
  { name: "Runyararo", avgLevel: 57.7, currentLevel: 57.6, minLevel: 30.1, maxLevel: 76.4, avgVolume: 2307, distributedM3: 1852, uptimePct: 77.8, alertCount: 1 },
];

const generateConsistentTrends = () => {
  const trendDates = [
    "05-30", "05-31", "06-01", "06-02", "06-03", "06-04",
    "06-05", "06-06", "06-07", "06-08", "06-09", "06-10",
    "06-11", "06-12", "06-13", "06-14", "06-15", "06-16",
    "06-17", "06-18", "06-19", "06-20", "06-21", "06-22"
  ];
  
  const tankConfigs = [
    { name: "Chesvingo", avg: 57.7, min: 40.8, max: 76.1, minDay: 2, maxDay: 12 },
    { name: "Mucheke", avg: 52.5, min: 31.4, max: 73.9, minDay: 12, maxDay: 4 },
    { name: "Rujeko A", avg: 56.8, min: 38.2, max: 81.3, minDay: 8, maxDay: 18 },
    { name: "Rujeko B", avg: 47.7, min: 22.0, max: 69.9, minDay: 18, maxDay: 8 },
    { name: "Runyararo", avg: 57.7, min: 30.1, max: 76.4, minDay: 15, maxDay: 22 },
  ];
  
  const tankSeries: Record<string, number[]> = {};
  
  tankConfigs.forEach((tc, tankIdx) => {
    const arr = new Array(24).fill(0);
    arr[tc.minDay] = tc.min;
    arr[tc.maxDay] = tc.max;
    
    let sumRemaining = 24 * tc.avg - tc.min - tc.max;
    let tempSum = 0;
    const indices = [];
    for (let i = 0; i < 24; i++) {
      if (i !== tc.minDay && i !== tc.maxDay) {
        indices.push(i);
        const val = tc.avg + Math.sin(i * 0.6 + tankIdx) * (tc.max - tc.min) * 0.22;
        arr[i] = val;
        tempSum += val;
      }
    }
    
    const diff = sumRemaining - tempSum;
    const adj = diff / 22;
    
    let finalSum = tc.min + tc.max;
    for (const idx of indices) {
      arr[idx] = Math.max(tc.min + 0.1, Math.min(tc.max - 0.1, Math.round((arr[idx] + adj) * 10) / 10));
      finalSum += arr[idx];
    }
    
    const roundingError = (24 * tc.avg) - finalSum;
    if (Math.abs(roundingError) > 0.01) {
      const lastIdx = indices[indices.length - 1];
      arr[lastIdx] = Math.round((arr[lastIdx] + roundingError) * 10) / 10;
    }
    
    tankSeries[tc.name] = arr;
  });
  
  const trend = [];
  for (let i = 0; i < 24; i++) {
    const pt: any = { date: trendDates[i] };
    let sum = 0;
    let minVal = 999;
    let maxVal = -999;
    
    tankConfigs.forEach((tc) => {
      const val = tankSeries[tc.name][i];
      pt[tc.name] = val;
      sum += val;
      if (val < minVal) minVal = val;
      if (val > maxVal) maxVal = val;
    });
    
    pt.avgLevel = Math.round((sum / 5) * 10) / 10;
    pt.minLevel = minVal;
    pt.maxLevel = maxVal;
    trend.push(pt);
  }
  
  return trend;
};

const reportChartTrend = generateConsistentTrends();

const reportAlerts: ReportAlertItem[] = [
  { id: "ra1", title: "Critical Low Level", severity: "critical", message: "Water level critical low at Rujeko A", tankName: "Rujeko A", createdAt: "22 Jun,2026", status: "active" },
  { id: "ra2", title: "Low Water Level", severity: "warning", message: "Water level low at Chesvingo", tankName: "Chesvingo", createdAt: "22 Jun,2026", status: "active" },
  { id: "ra3", title: "Level Dropping", severity: "warning", message: "Water level dropping at Mucheke", tankName: "Mucheke", createdAt: "21 Jun,2026", status: "active" },
  { id: "ra4", title: "Critical Low Level", severity: "critical", message: "Water level critical low at Rujeko A", tankName: "Rujeko A", createdAt: "20 Jun,2026", status: "active" },
  { id: "ra5", title: "Level Below Average", severity: "info", message: "Water level below average at Runyararo", tankName: "Runyararo", createdAt: "19 Jun,2026", status: "resolved" },
  { id: "ra6", title: "Low Water Level", severity: "warning", message: "Water level low at Rujeko B", tankName: "Rujeko B", createdAt: "17 Jun,2026", status: "resolved" },
  { id: "ra7", title: "Critical Low Level", severity: "critical", message: "Water level critical low at Chesvingo", tankName: "Chesvingo", createdAt: "15 Jun,2026", status: "resolved" },
  { id: "ra8", title: "Communication Delay", severity: "warning", message: "Communication delay at Mucheke", tankName: "Mucheke", createdAt: "12 Jun,2026", status: "resolved" },
  { id: "ra9", title: "Critical Low Level", severity: "critical", message: "Water level critical low at Rujeko A", tankName: "Rujeko A", createdAt: "07 Jun,2026", status: "resolved" },
  { id: "ra10", title: "Low Water Level", severity: "warning", message: "Water level low at Chesvingo", tankName: "Chesvingo", createdAt: "01 Jun,2026", status: "resolved" },
];

export function buildGeneratedReport(
  category: "operational" | "executive" | "financial",
  startDate: string,
  endDate: string
): GeneratedReportData {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const daysInPeriod = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));

  const base = {
    category,
    summary: {
      totalTanks: 5,
      onlineTanks: 5,
      avgLevel: 54.5,
      totalVolume: 9039,
      totalAlerts: 10,
      criticalCount: 4,
      daysInPeriod: 30,
      uptimePct: 77.8,
    },
    tankStats: reportTankStats,
    alerts: reportAlerts,
    chartTrend: reportChartTrend,
  };

  if (category === "executive") {
    return {
      ...base,
      summary: { ...base.summary, healthScore: 78 },
      healthDistribution: [
        { name: "Healthy (≥60%)", value: 2, fill: "#10b981" },
        { name: "Moderate (30–59%)", value: 3, fill: "#f59e0b" },
        { name: "Critical (<30%)", value: 0, fill: "#ef4444" },
      ],
    };
  }

  if (category === "financial") {
    const perTankFinancial: ReportFinancialItem[] = [
      { name: "Chesvingo", distributedM3: 48240, estimatedRevenue: 72360, opsCost: 14472, netContribution: 57888 },
      { name: "Mucheke", distributedM3: 66000, estimatedRevenue: 99000, opsCost: 19800, netContribution: 79200 },
      { name: "Rujeko A", distributedM3: 35640, estimatedRevenue: 53460, opsCost: 10692, netContribution: 42768 },
      { name: "Rujeko B", distributedM3: 32820, estimatedRevenue: 49230, opsCost: 9846, netContribution: 39384 },
      { name: "Runyararo", distributedM3: 76920, estimatedRevenue: 115380, opsCost: 23076, netContribution: 92304 },
    ];
    const totalRevenue = perTankFinancial.reduce((s, t) => s + t.estimatedRevenue, 0);
    const totalOpsCost = perTankFinancial.reduce((s, t) => s + t.opsCost, 0);
    return {
      ...base,
      summary: {
        ...base.summary,
        totalRevenue,
        totalOpsCost,
        netContribution: totalRevenue - totalOpsCost,
      },
      perTankFinancial,
    };
  }

  return base;
}

export function generateTankReadings(tank: ProposalTank, hours: number): TankReadingPoint[] {
  const points: TankReadingPoint[] = [];
  const now = new Date("2026-06-22T07:11:04.938Z");
  const base = tank.currentLevel;
  const span = Math.min(hours, 168);

  for (let i = span; i >= 0; i--) {
    const ts = new Date(now.getTime() - i * 60 * 60 * 1000);
    const wave = Math.sin(((span - i) / span) * Math.PI) * 8;
    const level = Math.max(15, Math.min(95, Math.round((base + wave + (Math.random() - 0.5) * 2) * 10) / 10));
    const volume = Math.round((level / 100) * tank.capacity * 10) / 10;
    points.push({
      id: `${tank.id}-${i}`,
      tankId: tank.id,
      waterLevel: level,
      volume,
      timestamp: ts.toISOString(),
    });
  }
  return points;
}

export interface Tank {
  id: string;
  name: string;
  levelPercent: number;
  volumeM3: number;
  capacityM3: number;
  status: "Online" | "Offline";
  lastUpdate: string;
  alertsCount: number;
  location: string;
  signalStrength: number;
  batteryLevel?: number;
  trend?: string;
}

export function toLegacyTank(t: ProposalTank): Tank {
  return {
    id: t.id,
    name: t.name,
    levelPercent: t.currentLevel,
    volumeM3: t.latestReading?.volume ?? Math.round((t.currentLevel / 100) * t.capacity),
    capacityM3: t.capacity,
    status: t.status === "online" ? "Online" : "Offline",
    lastUpdate: new Date(t.lastCommunication).toLocaleDateString(),
    alertsCount: t._count.alerts,
    location: t.location,
    signalStrength: t.signalStrength,
    batteryLevel: t.batteryLevel,
    trend: t.trend,
  };
}

export const mockTanks: Tank[] = mockProposalTanks.map(toLegacyTank);

export interface TankReading {
  id: string;
  tankId: string;
  timestamp: string;
  levelPercent: number;
  volumeM3: number;
}

export const mockReadings: Record<string, TankReading[]> = Object.fromEntries(
  mockProposalTanks.map((t) => [
    t.id,
    generateTankReadings(t, 168).map((r) => ({
      id: r.id,
      tankId: r.tankId,
      timestamp: r.timestamp,
      levelPercent: r.waterLevel,
      volumeM3: r.volume,
    })),
  ])
);

export interface AnalyticsTrend {
  name: string;
  [tankName: string]: number | string;
}

export const mockTrends: AnalyticsTrend[] = mockAnalyticsTrends.trend.map((t) => {
  const row: AnalyticsTrend = { name: t.time.slice(5) };
  mockAnalyticsTrends.perTankTrend
    .filter((p) => p.time === t.time)
    .forEach((p) => { row[p.name] = p.avgLevel; });
  return row;
});

export interface Alert {
  id: string;
  tankId: string;
  tankName: string;
  type: string;
  severity: "Critical" | "Warning" | "Info";
  status: "Triggered" | "Acknowledged" | "Resolved";
  triggeredAt: string;
  triggeredAtText?: string;
  message: string;
  title?: string;
}

function mapAlert(a: AlertItem): Alert {
  return {
    id: a.id,
    tankId: a.tankId,
    tankName: a.tank.name,
    type: a.title,
    severity: a.severity === "critical" ? "Critical" : a.severity === "warning" ? "Warning" : "Info",
    status: a.status === "active" ? "Triggered" : "Resolved",
    triggeredAt: a.createdAt,
    triggeredAtText: new Date(a.createdAt).toLocaleDateString(),
    message: a.message,
    title: a.title,
  };
}

export const mockAlerts: Alert[] = mockProposalAlerts.map(mapAlert);

export interface Report {
  id: string;
  name: string;
  type: "PDF" | "CSV";
  status: "Ready" | "Generating" | "Failed";
  generatedAt: string;
  dateRange: string;
  tanks: string[];
  size: string;
  category: "operational" | "executive" | "financial";
  title?: string;
  reportType?: string;
  startDate?: string;
  endDate?: string;
  reportData?: GeneratedReportData;
}

function formatReportDateShort(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export const mockReports: Report[] = mockProposalReports.map((r) => ({
  id: r.id,
  name: r.title,
  title: r.title,
  type: "PDF",
  status: "Ready",
  generatedAt: r.generatedAt,
  dateRange: `${formatReportDateShort(r.startDate)} — ${formatReportDateShort(r.endDate)}`,
  tanks: mockProposalTanks.map((t) => t.name),
  size: "1.2 MB",
  category: r.category,
  reportType: r.type,
  startDate: r.startDate,
  endDate: r.endDate,
}));
