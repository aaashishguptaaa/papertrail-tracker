import { SERVICE_TARGETS } from "@/lib/config";
import { computeDueDate } from "@/lib/domain/workingDays";
import {
  LINEAR_STAGES,
  STAGE_LABELS,
  isLinearStage,
  isServiceType,
  type CustomerStatusStep,
  type CustomerStatusView,
  type LinearStage,
  type OrderRecord,
} from "@/lib/domain/types";

const PLAIN_STAGE_EXPLANATIONS: Record<LinearStage, string> = {
  RECEIVED:
    "We have your order and will check your documents next. You do not need to do anything right now.",
  DOCS_CHECKED:
    "Your documents look good and are ready to be submitted for processing.",
  SUBMITTED:
    "Your application has been submitted and is being processed. We will update you as soon as it is issued.",
  ISSUED:
    "Great news — your document has been issued and we are preparing it for delivery.",
  DELIVERED:
    "Your document has been delivered. Thank you for using PaperTrail!",
};

/**
 * Converts an internal database order into a customer-safe status view.
 *
 * Security & UX design:
 * - Uses an explicit allow-list so new internal fields can never leak accidentally.
 * - Hides internal staff names, audit history logs, internal hold wording,
 *   SLA risk labels ("LATE" / "AT RISK"), and duplicate-order warnings.
 * - Translates internal stages into plain language a customer understands.
 */
export function toCustomerStatusView(order: OrderRecord): CustomerStatusView {
  const serviceType = isServiceType(order.service) ? order.service : "POLICE_CERT";
  const serviceLabel = SERVICE_TARGETS[serviceType].label;
  const dueDate = computeDueDate(order.receivedOn, serviceType);

  const isOnHold = order.stage === "ON_HOLD";
  const isDelivered = order.stage === "DELIVERED";

  const activeStage: LinearStage = isOnHold
    ? isLinearStage(order.heldFrom ?? "")
      ? (order.heldFrom as LinearStage)
      : "RECEIVED"
    : isLinearStage(order.stage)
      ? order.stage
      : "RECEIVED";

  const currentIdx = LINEAR_STAGES.indexOf(activeStage);

  const steps: CustomerStatusStep[] = LINEAR_STAGES.map((stage, idx) => {
    if (isDelivered) {
      return { key: stage, label: STAGE_LABELS[stage], state: "completed" };
    }
    if (idx < currentIdx) {
      return { key: stage, label: STAGE_LABELS[stage], state: "completed" };
    }
    if (idx === currentIdx) {
      return {
        key: stage,
        label: STAGE_LABELS[stage],
        state: isOnHold ? "paused" : "current",
      };
    }
    return { key: stage, label: STAGE_LABELS[stage], state: "upcoming" };
  });

  const statusHeadline = isOnHold
    ? "Action needed — order paused"
    : isDelivered
      ? "Delivered"
      : `In progress: ${STAGE_LABELS[activeStage]}`;

  const plainExplanation = isOnHold
    ? `Your order is temporarily paused at "${STAGE_LABELS[activeStage]}". Please check your email for details from our team, or reply quoting reference ${order.reference}.`
    : PLAIN_STAGE_EXPLANATIONS[activeStage];

  return {
    reference: order.reference,
    serviceLabel,
    statusHeadline,
    plainExplanation,
    isOnHold,
    isDelivered,
    estimatedReadyOn: isDelivered ? null : dueDate,
    lastUpdatedOn: order.stageSince,
    progressStep: currentIdx + 1,
    totalSteps: LINEAR_STAGES.length,
    steps,
  };
}
