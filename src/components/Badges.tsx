import type { RiskStatus } from "@/lib/domain/types";

export function RiskBadge({ status }: { status: RiskStatus }) {
  const styles: Record<RiskStatus, string> = {
    LATE: "bg-red-50 text-red-700 border-red-200",
    AT_RISK: "bg-amber-50 text-amber-800 border-amber-200",
    ON_TRACK: "bg-emerald-50 text-emerald-700 border-emerald-200",
    DELIVERED: "bg-slate-100 text-slate-600 border-slate-200",
  };
  const labels: Record<RiskStatus, string> = {
    LATE: "Late",
    AT_RISK: "At risk",
    ON_TRACK: "On track",
    DELIVERED: "Delivered",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

export function StageBadge({
  stage,
  label,
}: {
  stage: string;
  label: string;
}) {
  const isHold = stage === "ON_HOLD";
  const isDelivered = stage === "DELIVERED";

  const cls = isHold
    ? "bg-orange-50 text-orange-800 border-orange-200"
    : isDelivered
      ? "bg-slate-100 text-slate-600 border-slate-200"
      : "bg-blue-50 text-blue-700 border-blue-200";

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${cls}`}
    >
      {label}
    </span>
  );
}

export function formatDueCountdown(
  riskStatus: RiskStatus,
  workingDaysToDue: number,
): string {
  if (riskStatus === "DELIVERED") return "Complete";
  if (workingDaysToDue < 0) {
    const n = Math.abs(workingDaysToDue);
    return `${n} working ${n === 1 ? "day" : "days"} overdue`;
  }
  if (workingDaysToDue === 0) return "Due today";
  return `${workingDaysToDue} working ${workingDaysToDue === 1 ? "day" : "days"} left`;
}
