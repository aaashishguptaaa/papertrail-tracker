import { AT_RISK_WORKING_DAYS, DAILY_PICK_LIMIT } from "@/lib/config";
import type { OrderView, PriorityOrderView } from "@/lib/domain/types";

/**
 * Part 2: "I start at 9 am with 40 open orders and time to work on 10. Which 10 should I pick?"
 *
 * Ranking strategy (simple, explainable, deterministic):
 * 1. Exclude DELIVERED orders completely.
 * 2. Prioritize actionable (non-ON_HOLD) orders ahead of ON_HOLD orders, because
 *    the ops team can usually move active orders immediately while held orders may
 *    be blocked waiting on the customer.
 * 3. Rank by urgency using the EARLIER of the SLA due date and the customer's
 *    `neededBy` date (so impossible promises like PT-1011 aren't ignored).
 *    - Tier 4: SLA overdue (LATE)
 *    - Tier 3: Customer `neededBy` has passed
 *    - Tier 2: SLA due today / within 2 working days (AT_RISK)
 *    - Tier 1: Customer `neededBy` within 2 working days
 *    - Tier 0: On track
 * 4. Break ties by earliest effective deadline, then oldest `stageSince`
 *    (longest time sitting in the current stage) so older orders don't starve.
 * 5. If fewer than 10 active orders exist, surface overdue/legacy-problem ON_HOLD
 *    orders next so stuck holds (like PT-1009 with no hold reason) get chased.
 */
function scoreOrder(order: OrderView): {
  tier: number;
  effectiveDeadline: string;
  isHeld: number;
  score: number;
  reason: string;
} {
  const isHeld = order.stage === "ON_HOLD" ? 1 : 0;

  const effectiveDeadline =
    order.neededBy && order.neededBy < order.dueDate
      ? order.neededBy
      : order.dueDate;

  let tier = 0;
  let reason = "";

  if (order.riskStatus === "LATE") {
    tier = 4;
    const overdue = Math.abs(order.workingDaysToDue);
    reason = `${overdue} wd overdue (SLA ${order.dueDate})`;
  } else if (
    order.workingDaysToNeededBy !== null &&
    order.workingDaysToNeededBy < 0
  ) {
    tier = 3;
    const overdue = Math.abs(order.workingDaysToNeededBy);
    reason = `Customer needed ${overdue} wd ago (${order.neededBy})`;
  } else if (order.riskStatus === "AT_RISK") {
    tier = 2;
    reason =
      order.workingDaysToDue === 0
        ? "Due today (SLA)"
        : `Due in ${order.workingDaysToDue} wd (SLA ${order.dueDate})`;
  } else if (
    order.workingDaysToNeededBy !== null &&
    order.workingDaysToNeededBy <= AT_RISK_WORKING_DAYS
  ) {
    tier = 1;
    reason = `Customer needs in ${order.workingDaysToNeededBy} wd (${order.neededBy})`;
  } else if (order.neededBeforeSla && order.neededBy) {
    tier = 1;
    reason = `Customer needs ${order.neededBy} (before SLA ${order.dueDate})`;
  } else {
    tier = 0;
    reason = `On track (due ${order.dueDate})`;
  }

  if (isHeld) {
    reason = order.missingLegacyHoldReason
      ? `On hold, missing reason · ${reason}`
      : `On hold (follow up) · ${reason}`;
  } else if (order.possibleDuplicateRefs.length > 0) {
    reason += ` · Verify duplicate (${order.possibleDuplicateRefs.join(", ")})`;
  }

  // Higher numeric score = higher priority (active > held, higher tier first)
  const score = (isHeld ? 0 : 100) + tier * 10;
  return { tier, effectiveDeadline, isHeld, score, reason };
}

export function selectTopPriorityOrders(
  orders: OrderView[],
  limit = DAILY_PICK_LIMIT,
): PriorityOrderView[] {
  const candidates = orders
    .filter((o) => o.stage !== "DELIVERED")
    .map((order) => ({ order, meta: scoreOrder(order) }));

  candidates.sort((a, b) => {
    // 1. Actionable orders before ON_HOLD orders
    if (a.meta.isHeld !== b.meta.isHeld) {
      return a.meta.isHeld - b.meta.isHeld;
    }
    // 2. Higher urgency tier first
    if (a.meta.tier !== b.meta.tier) {
      return b.meta.tier - a.meta.tier;
    }
    // 3. Earliest effective deadline (SLA or neededBy)
    if (a.meta.effectiveDeadline !== b.meta.effectiveDeadline) {
      return a.meta.effectiveDeadline.localeCompare(b.meta.effectiveDeadline);
    }
    // 4. Longest time waiting in current stage (oldest stageSince)
    if (a.order.stageSince !== b.order.stageSince) {
      return a.order.stageSince.localeCompare(b.order.stageSince);
    }
    // 5. Deterministic final tie-breaker
    return a.order.reference.localeCompare(b.order.reference);
  });

  return candidates.slice(0, limit).map((item, idx) => ({
    ...item.order,
    priorityRank: idx + 1,
    priorityScore: item.meta.score,
    priorityReason: item.meta.reason,
  }));
}
