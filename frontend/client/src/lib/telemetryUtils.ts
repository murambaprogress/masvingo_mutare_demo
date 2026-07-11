/** Shared helpers aligned with masvingoproposal.space-z.ai data presentation */

export const TANK_ORDER = ["Mucheke", "Chesvingo", "Runyararo", "Rujeko A", "Rujeko B"] as const;

export const TANK_COLORS: Record<string, string> = {
  Mucheke: "#0ea5e9",
  Chesvingo: "#10b981",
  Runyararo: "#f59e0b",
  "Rujeko A": "#8b5cf6",
  "Rujeko B": "#ec4899",
};

export function getLevelStyle(level: number) {
  if (level >= 60) {
    return {
      text: "text-emerald-600",
      bar: "bg-emerald-500",
      dot: "bg-emerald-500",
    };
  }
  if (level >= 30) {
    return {
      text: "text-amber-600",
      bar: "bg-amber-500",
      dot: "bg-amber-500",
    };
  }
  return {
    text: "text-red-600",
    bar: "bg-red-500",
    dot: "bg-red-500",
  };
}

export function formatVolumeM3(m3: number, decimals = 2): string {
  const ml = m3 / 1000;
  return `${ml.toFixed(decimals)} ML`;
}

export function formatVolumeShort(m3: number): string {
  const ml = m3 / 1000;
  return `${ml.toFixed(2)} ML`;
}

export function formatCurrency(amount: number): string {
  return `$${Math.round(amount).toLocaleString()}`;
}

export function formatReportDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "numeric",
    day: "numeric",
    year: "numeric",
  });
}

export function formatChartDate(iso: string): string {
  const d = new Date(iso.includes("T") ? iso : `${iso}T00:00:00`);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function formatTrendLabel(trend: string): string {
  if (trend === "up") return "Rising";
  if (trend === "down") return "Falling";
  return "Stable";
}

export const TIME_RANGES = [
  { label: "24h", hours: 24 },
  { label: "7d", hours: 168 },
  { label: "30d", hours: 720 },
  { label: "90d", hours: 2160 },
  { label: "6mo", hours: 4320 },
] as const;

export const ANALYTICS_RANGES = [
  { label: "24h", hours: 24, autoGroup: "hourly" as const },
  { label: "7d", hours: 168, autoGroup: "daily" as const },
  { label: "30d", hours: 720, autoGroup: "daily" as const },
  { label: "90d", hours: 2160, autoGroup: "weekly" as const },
  { label: "6mo", hours: 4320, autoGroup: "monthly" as const },
] as const;

export const GROUP_BY_OPTIONS = [
  { value: "auto", label: "Auto" },
  { value: "hourly", label: "Hourly" },
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "yearly", label: "Yearly" },
] as const;

export const REPORT_DATE_PRESETS = [
  { label: "7 days", days: 7 },
  { label: "30 days", days: 30 },
  { label: "90 days", days: 90 },
] as const;
