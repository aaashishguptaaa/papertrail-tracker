import {
  LINEAR_STAGES,
  STAGE_LABELS,
  isLinearStage,
  type LinearStage,
  type OrderStage,
} from "@/lib/domain/types";

export interface TransitionState {
  stage: string;
  heldFrom: string | null;
}

export type TransitionResult =
  | {
      ok: true;
      fromStage: OrderStage;
      toStage: OrderStage;
      reason: string | null;
    }
  | {
      ok: false;
      httpStatus: 400 | 409;
      code: string;
      message: string;
    };

/** Returns the next linear stage after `stage`, or null if none exists. */
export function getNextLinearStage(stage: string): LinearStage | null {
  if (!isLinearStage(stage)) return null;
  const idx = LINEAR_STAGES.indexOf(stage);
  if (idx < 0 || idx >= LINEAR_STAGES.length - 1) return null;
  return LINEAR_STAGES[idx + 1];
}

/**
 * Validates moving an order forward by exactly one stage.
 * Rejects skipping stages, moving an ON_HOLD order, or moving past DELIVERED.
 */
export function validateAdvanceStage(
  order: TransitionState,
  requestedTargetStage?: string,
): TransitionResult {
  if (order.stage === "ON_HOLD") {
    return {
      ok: false,
      httpStatus: 409,
      code: "ORDER_ON_HOLD",
      message: "Cannot advance an order while it is on hold. Resume it first.",
    };
  }

  if (order.stage === "DELIVERED") {
    return {
      ok: false,
      httpStatus: 409,
      code: "ALREADY_DELIVERED",
      message: "Order is already delivered and cannot move further.",
    };
  }

  const next = getNextLinearStage(order.stage);
  if (!next || !isLinearStage(order.stage)) {
    return {
      ok: false,
      httpStatus: 409,
      code: "INVALID_CURRENT_STAGE",
      message: `Cannot advance from unknown stage "${order.stage}".`,
    };
  }

  // If a caller explicitly passes targetStage to the API, reject jumps or backwards moves.
  if (requestedTargetStage !== undefined && requestedTargetStage !== next) {
    return {
      ok: false,
      httpStatus: 400,
      code: "INVALID_STAGE_TRANSITION",
      message: `Orders move one step at a time. From "${STAGE_LABELS[order.stage]}" you can only move to "${STAGE_LABELS[next]}" (${next}), not "${requestedTargetStage}".`,
    };
  }

  return {
    ok: true,
    fromStage: order.stage,
    toStage: next,
    reason: null,
  };
}

/**
 * Validates putting an order ON_HOLD.
 * Allowed from any active stage except DELIVERED (and not already ON_HOLD).
 * A non-empty reason is strictly required.
 */
export function validatePutOnHold(
  order: TransitionState,
  rawReason: string | undefined | null,
): TransitionResult {
  if (order.stage === "DELIVERED") {
    return {
      ok: false,
      httpStatus: 409,
      code: "CANNOT_HOLD_DELIVERED",
      message: "Delivered orders cannot be put on hold.",
    };
  }

  if (order.stage === "ON_HOLD") {
    return {
      ok: false,
      httpStatus: 409,
      code: "ALREADY_ON_HOLD",
      message: "Order is already on hold.",
    };
  }

  if (!isLinearStage(order.stage)) {
    return {
      ok: false,
      httpStatus: 409,
      code: "INVALID_CURRENT_STAGE",
      message: `Cannot place order on hold from unknown stage "${order.stage}".`,
    };
  }

  const reason = (rawReason ?? "").trim();
  if (reason.length === 0) {
    return {
      ok: false,
      httpStatus: 400,
      code: "HOLD_REASON_REQUIRED",
      message: "A reason is required when putting an order on hold.",
    };
  }

  return {
    ok: true,
    fromStage: order.stage,
    toStage: "ON_HOLD",
    reason,
  };
}

/**
 * Validates taking an order off hold.
 * Must currently be ON_HOLD and must return to the exact stage recorded in `heldFrom`.
 */
export function validateResumeHold(order: TransitionState): TransitionResult {
  if (order.stage !== "ON_HOLD") {
    return {
      ok: false,
      httpStatus: 409,
      code: "NOT_ON_HOLD",
      message: "Only orders that are currently on hold can be resumed.",
    };
  }

  if (
    !order.heldFrom ||
    !isLinearStage(order.heldFrom) ||
    order.heldFrom === "DELIVERED"
  ) {
    return {
      ok: false,
      httpStatus: 409,
      code: "MISSING_HELD_FROM",
      message:
        "This order is missing a valid previous stage (heldFrom) and cannot be resumed automatically.",
    };
  }

  return {
    ok: true,
    fromStage: "ON_HOLD",
    toStage: order.heldFrom,
    reason: `Resumed to ${STAGE_LABELS[order.heldFrom]}`,
  };
}
