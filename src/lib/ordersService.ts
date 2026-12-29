import { SERVICE_TARGETS, getToday } from "@/lib/config";
import { prisma } from "@/lib/db";
import { getNextLinearStage } from "@/lib/domain/transitions";
import {
  STAGE_LABELS,
  isLinearStage,
  isOrderStage,
  isServiceType,
  type OrderHistoryView,
  type OrderRecord,
  type OrderView,
} from "@/lib/domain/types";
import {
  computeDueDate,
  computeRiskStatus,
  detectPossibleDuplicates,
  workingDaysBetween,
} from "@/lib/domain/workingDays";

export function enrichOrder(
  record: OrderRecord,
  duplicateMap: Map<string, string[]>,
  today = getToday(),
): OrderView {
  const serviceType = isServiceType(record.service)
    ? record.service
    : "POLICE_CERT";
  const serviceMeta = SERVICE_TARGETS[serviceType];
  const dueDate = computeDueDate(record.receivedOn, serviceType);
  const workingDaysToDue = workingDaysBetween(today, dueDate);
  const workingDaysToNeededBy = record.neededBy
    ? workingDaysBetween(today, record.neededBy)
    : null;
  const workingDaysInStage = Math.max(0, workingDaysBetween(record.stageSince, today));
  const riskStatus = computeRiskStatus(record.stage, dueDate, today);

  const stageLabel = isOrderStage(record.stage)
    ? STAGE_LABELS[record.stage]
    : record.stage;
  const heldFromLabel =
    record.heldFrom && isLinearStage(record.heldFrom)
      ? STAGE_LABELS[record.heldFrom]
      : null;

  const nextStage = getNextLinearStage(record.stage);
  const canAdvance = nextStage !== null;
  const canHold = record.stage !== "DELIVERED" && record.stage !== "ON_HOLD";
  const canResume = record.stage === "ON_HOLD" && heldFromLabel !== null;

  return {
    ...record,
    serviceLabel: serviceMeta.label,
    targetWorkingDays: serviceMeta.targetWorkingDays,
    stageLabel,
    heldFromLabel,
    dueDate,
    workingDaysToDue,
    workingDaysToNeededBy,
    neededBeforeSla: record.neededBy !== null && record.neededBy < dueDate,
    workingDaysInStage,
    riskStatus,
    possibleDuplicateRefs: duplicateMap.get(record.reference) ?? [],
    nextStage,
    nextStageLabel: nextStage ? STAGE_LABELS[nextStage] : null,
    canAdvance,
    canHold,
    canResume,
    missingLegacyHoldReason:
      record.stage === "ON_HOLD" && (!record.holdReason || !record.holdReason.trim()),
  };
}

export async function listEnrichedOrders(): Promise<{
  today: string;
  orders: OrderView[];
}> {
  const today = getToday();
  const rows = await prisma.order.findMany({
    orderBy: { reference: "asc" },
  });
  const duplicateMap = detectPossibleDuplicates(rows);
  const orders = rows.map((row) => enrichOrder(row, duplicateMap, today));
  return { today, orders };
}

export async function getOrderDetail(reference: string): Promise<{
  today: string;
  order: OrderView;
  history: OrderHistoryView[];
} | null> {
  const today = getToday();
  const allRows = await prisma.order.findMany({
    select: {
      reference: true,
      emailNorm: true,
      service: true,
      receivedOn: true,
    },
  });
  const record = await prisma.order.findUnique({
    where: { reference: reference.trim().toUpperCase() },
    include: {
      history: {
        orderBy: [{ changedAt: "desc" }, { id: "desc" }],
      },
    },
  });

  if (!record) return null;

  const duplicateMap = detectPossibleDuplicates(allRows);
  const order = enrichOrder(record, duplicateMap, today);
  const history: OrderHistoryView[] = record.history.map((h) => ({
    id: h.id,
    action: h.action,
    fromStage: h.fromStage,
    toStage: h.toStage,
    reason: h.reason,
    actorName: h.actorName,
    changedAt: h.changedAt.toISOString(),
  }));

  return { today, order, history };
}
