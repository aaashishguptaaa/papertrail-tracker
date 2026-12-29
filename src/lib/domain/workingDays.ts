import { AT_RISK_WORKING_DAYS, SERVICE_TARGETS } from "@/lib/config";
import type { OrderRecord, RiskStatus, ServiceType } from "@/lib/domain/types";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Parse a YYYY-MM-DD calendar date into a UTC Date at midnight.
 * Using UTC avoids timezone shifts (e.g. IST vs UTC moving a date by 1 day).
 */
export function parseIsoDate(dateStr: string): Date {
  if (!ISO_DATE_RE.test(dateStr)) {
    throw new Error(`Invalid ISO date string: "${dateStr}"`);
  }
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  ) {
    throw new Error(`Non-existent calendar date: "${dateStr}"`);
  }
  return date;
}

export function formatIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** True for Monday (1) through Friday (5). Public holidays are ignored per spec. */
export function isWorkingDay(date: Date): boolean {
  const day = date.getUTCDay();
  return day >= 1 && day <= 5;
}

/**
 * Adds N working days AFTER startDateStr.
 * Spec: "Day 1 is the first working day after the order is received."
 * Example: received Friday 2027-01-08 -> Day 1 is Monday 2027-01-11.
 * Example: received Saturday 2027-01-02 -> Day 1 is Monday 2027-01-04.
 */
export function addWorkingDays(startDateStr: string, workingDays: number): string {
  if (!Number.isInteger(workingDays) || workingDays < 0) {
    throw new Error(`workingDays must be a non-negative integer, got ${workingDays}`);
  }
  const cursor = parseIsoDate(startDateStr);
  let counted = 0;

  while (counted < workingDays) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    if (isWorkingDay(cursor)) {
      counted += 1;
    }
  }

  return formatIsoDate(cursor);
}

/**
 * Signed count of working days moving from `fromDateStr` to `toDateStr`.
 * - Same day -> 0
 * - Future target (Mon 11 -> Wed 13) -> +2
 * - Past target (Mon 11 -> Fri 08) -> -1
 * Public holidays are ignored.
 */
export function workingDaysBetween(fromDateStr: string, toDateStr: string): number {
  if (fromDateStr === toDateStr) return 0;

  const forward = fromDateStr < toDateStr;
  const start = parseIsoDate(forward ? fromDateStr : toDateStr);
  const end = parseIsoDate(forward ? toDateStr : fromDateStr);

  let count = 0;
  while (start.getTime() < end.getTime()) {
    start.setUTCDate(start.getUTCDate() + 1);
    if (isWorkingDay(start)) {
      count += 1;
    }
  }

  return forward ? count : -count;
}

export function computeDueDate(receivedOn: string, service: ServiceType): string {
  const { targetWorkingDays } = SERVICE_TARGETS[service];
  return addWorkingDays(receivedOn, targetWorkingDays);
}

/**
 * Computes risk status against `today`:
 * - DELIVERED orders are never late or at risk.
 * - LATE: dueDate has passed (< today) and not delivered.
 * - AT_RISK: due today or within the next 2 working days.
 * - ON_TRACK: more than 2 working days remaining.
 *
 * NOTE: ON_HOLD orders keep their original SLA clock running so stalled holds
 * (like PT-1009) stay visible to operations rather than disappearing silently.
 */
export function computeRiskStatus(
  stage: string,
  dueDate: string,
  today: string,
): RiskStatus {
  if (stage === "DELIVERED") return "DELIVERED";
  if (dueDate < today) return "LATE";

  const remaining = workingDaysBetween(today, dueDate);
  if (remaining <= AT_RISK_WORKING_DAYS) return "AT_RISK";

  return "ON_TRACK";
}

/**
 * Flags potential duplicates without deleting them:
 * same normalized email + same service + same received date.
 */
export function detectPossibleDuplicates(
  orders: Pick<OrderRecord, "reference" | "emailNorm" | "service" | "receivedOn">[],
): Map<string, string[]> {
  const buckets = new Map<string, string[]>();

  for (const order of orders) {
    const key = `${order.emailNorm}|${order.service}|${order.receivedOn}`;
    const list = buckets.get(key) ?? [];
    list.push(order.reference);
    buckets.set(key, list);
  }

  const result = new Map<string, string[]>();
  for (const refs of buckets.values()) {
    if (refs.length < 2) continue;
    for (const ref of refs) {
      result.set(
        ref,
        refs.filter((other) => other !== ref),
      );
    }
  }

  return result;
}
