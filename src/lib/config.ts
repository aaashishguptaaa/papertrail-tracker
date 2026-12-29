import type { ServiceType } from "@/lib/domain/types";

/**
 * Single place to change "today" for the whole app.
 * You can also override it via the APP_TODAY environment variable (YYYY-MM-DD).
 */
export const DEFAULT_TODAY = "2027-01-11"; // Monday 11 January 2027

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function getToday(): string {
  const override = process.env.APP_TODAY?.trim();
  if (override && ISO_DATE_RE.test(override)) {
    return override;
  }
  return DEFAULT_TODAY;
}

export const SERVICE_TARGETS: Record<
  ServiceType,
  { label: string; targetWorkingDays: number }
> = {
  POLICE_CERT: { label: "Police certificate", targetWorkingDays: 10 },
  APOSTILLE: { label: "Apostille", targetWorkingDays: 7 },
  FINGERPRINT: { label: "Fingerprinting", targetWorkingDays: 3 },
};

/** Orders due today or within the next N working days are flagged "At risk". */
export const AT_RISK_WORKING_DAYS = 2;

/** Number of orders the operations lead can pick in a morning (Part 2). */
export const DAILY_PICK_LIMIT = 10;
