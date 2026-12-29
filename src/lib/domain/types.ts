export const SERVICE_TYPES = [
  "POLICE_CERT",
  "APOSTILLE",
  "FINGERPRINT",
] as const;
export type ServiceType = (typeof SERVICE_TYPES)[number];

export const LINEAR_STAGES = [
  "RECEIVED",
  "DOCS_CHECKED",
  "SUBMITTED",
  "ISSUED",
  "DELIVERED",
] as const;
export type LinearStage = (typeof LINEAR_STAGES)[number];

export const ORDER_STAGES = [...LINEAR_STAGES, "ON_HOLD"] as const;
export type OrderStage = (typeof ORDER_STAGES)[number];

export type RiskStatus = "LATE" | "AT_RISK" | "ON_TRACK" | "DELIVERED";

export type HistoryAction =
  | "IMPORTED"
  | "STAGE_ADVANCED"
  | "PUT_ON_HOLD"
  | "RESUMED";

export const STAGE_LABELS: Record<OrderStage, string> = {
  RECEIVED: "Received",
  DOCS_CHECKED: "Documents checked",
  SUBMITTED: "Submitted",
  ISSUED: "Issued",
  DELIVERED: "Delivered",
  ON_HOLD: "On hold",
};

export interface OrderRecord {
  id: string;
  reference: string;
  customerName: string;
  email: string;
  emailNorm: string;
  service: string;
  receivedOn: string;
  stage: string;
  stageSince: string;
  neededBy: string | null;
  heldFrom: string | null;
  holdReason: string | null;
}

export interface OrderHistoryView {
  id: string;
  action: string;
  fromStage: string | null;
  toStage: string;
  reason: string | null;
  actorName: string;
  changedAt: string;
}

export interface OrderView extends OrderRecord {
  serviceLabel: string;
  targetWorkingDays: number;
  stageLabel: string;
  heldFromLabel: string | null;
  dueDate: string;
  /** Working days until dueDate from today (negative = overdue, 0 = due today). */
  workingDaysToDue: number;
  /** Working days until customer's neededBy date from today, if provided. */
  workingDaysToNeededBy: number | null;
  /** True when the customer needs the document earlier than the service SLA target. */
  neededBeforeSla: boolean;
  /** Number of working days the order has been sitting in its current stage. */
  workingDaysInStage: number;
  riskStatus: RiskStatus;
  /** Other order references that look like potential duplicates. */
  possibleDuplicateRefs: string[];
  /** Human-readable next stage label if advancing is currently allowed. */
  nextStage: LinearStage | null;
  nextStageLabel: string | null;
  canAdvance: boolean;
  canHold: boolean;
  canResume: boolean;
  /** True when an ON_HOLD order has no recorded reason (legacy imported data). */
  missingLegacyHoldReason: boolean;
}

export interface PriorityOrderView extends OrderView {
  priorityRank: number;
  priorityScore: number;
  priorityReason: string;
}

export interface CustomerStatusStep {
  key: LinearStage;
  label: string;
  state: "completed" | "current" | "paused" | "upcoming";
}

/**
 * Intentionally minimal, safe projection sent to customers on /track.
 * Never exposes internal actor names, audit logs, internal hold notes,
 * SLA risk flags ("LATE"), email normalization, or duplicate warnings.
 */
export interface CustomerStatusView {
  reference: string;
  serviceLabel: string;
  statusHeadline: string;
  plainExplanation: string;
  isOnHold: boolean;
  isDelivered: boolean;
  estimatedReadyOn: string | null;
  lastUpdatedOn: string;
  progressStep: number;
  totalSteps: number;
  steps: CustomerStatusStep[];
}

export function isServiceType(value: string): value is ServiceType {
  return (SERVICE_TYPES as readonly string[]).includes(value);
}

export function isLinearStage(value: string): value is LinearStage {
  return (LINEAR_STAGES as readonly string[]).includes(value);
}

export function isOrderStage(value: string): value is OrderStage {
  return (ORDER_STAGES as readonly string[]).includes(value);
}
