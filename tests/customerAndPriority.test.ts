import { describe, expect, it } from "vitest";
import { toCustomerStatusView } from "@/lib/domain/customerView";
import { selectTopPriorityOrders } from "@/lib/domain/priority";
import { enrichOrder } from "@/lib/ordersService";
import type { OrderRecord } from "@/lib/domain/types";

function makeRecord(overrides: Partial<OrderRecord>): OrderRecord {
  return {
    id: "id-1",
    reference: "PT-9001",
    customerName: "Test User",
    email: "test@example.com",
    emailNorm: "test@example.com",
    service: "POLICE_CERT",
    receivedOn: "2027-01-04",
    stage: "RECEIVED",
    stageSince: "2027-01-04",
    neededBy: null,
    heldFrom: null,
    holdReason: null,
    ...overrides,
  };
}

describe("customer status projection (privacy & plain language)", () => {
  it("never exposes internal fields like holdReason, actor notes, riskStatus, or email", () => {
    const heldOrder = makeRecord({
      reference: "PT-1004",
      stage: "ON_HOLD",
      heldFrom: "RECEIVED",
      holdReason: "INTERNAL: customer payment bounced twice",
    });

    const view = toCustomerStatusView(heldOrder) as unknown as Record<string, unknown>;

    expect(view.reference).toBe("PT-1004");
    expect(view.isOnHold).toBe(true);
    expect(JSON.stringify(view)).not.toContain("bounced");
    expect(view.holdReason).toBeUndefined();
    expect(view.email).toBeUndefined();
    expect(view.emailNorm).toBeUndefined();
    expect(view.riskStatus).toBeUndefined();
    expect(view.history).toBeUndefined();
  });

  it("hides estimatedReadyOn once delivered", () => {
    const delivered = makeRecord({ stage: "DELIVERED" });
    const view = toCustomerStatusView(delivered);
    expect(view.isDelivered).toBe(true);
    expect(view.estimatedReadyOn).toBeNull();
    expect(view.steps.every((s) => s.state === "completed")).toBe(true);
  });
});

describe("Part 2 priority queue", () => {
  const today = "2027-01-11";
  const emptyDupes = new Map<string, string[]>();

  it("excludes DELIVERED and ranks active LATE -> AT_RISK -> urgent neededBy -> ON_HOLD", () => {
    const orders = [
      enrichOrder(
        makeRecord({
          reference: "PT-DELIV",
          service: "APOSTILLE",
          receivedOn: "2026-12-21",
          stage: "DELIVERED",
        }),
        emptyDupes,
        today,
      ),
      enrichOrder(
        makeRecord({
          reference: "PT-HELD-LATE",
          service: "POLICE_CERT",
          receivedOn: "2026-12-23",
          stage: "ON_HOLD",
          heldFrom: "DOCS_CHECKED",
          holdReason: null,
        }),
        emptyDupes,
        today,
      ),
      enrichOrder(
        makeRecord({
          reference: "PT-ONTRACK",
          service: "POLICE_CERT",
          receivedOn: "2027-01-08",
          stage: "RECEIVED",
          neededBy: null,
        }),
        emptyDupes,
        today,
      ),
      enrichOrder(
        makeRecord({
          reference: "PT-NEEDED-SOON",
          service: "POLICE_CERT",
          receivedOn: "2027-01-08",
          stage: "RECEIVED",
          neededBy: "2027-01-14",
        }),
        emptyDupes,
        today,
      ),
      enrichOrder(
        makeRecord({
          reference: "PT-ATRISK",
          service: "FINGERPRINT",
          receivedOn: "2027-01-07",
          stage: "RECEIVED",
        }),
        emptyDupes,
        today,
      ),
      enrichOrder(
        makeRecord({
          reference: "PT-LATE",
          service: "POLICE_CERT",
          receivedOn: "2026-12-24",
          stage: "SUBMITTED",
        }),
        emptyDupes,
        today,
      ),
    ];

    const top = selectTopPriorityOrders(orders, 10);
    expect(top.map((o) => o.reference)).toEqual([
      "PT-LATE",
      "PT-ATRISK",
      "PT-NEEDED-SOON",
      "PT-ONTRACK",
      "PT-HELD-LATE",
    ]);
  });

  it("never returns more than the daily limit", () => {
    const many = Array.from({ length: 15 }, (_, i) =>
      enrichOrder(
        makeRecord({ reference: `PT-${2000 + i}` }),
        emptyDupes,
        today,
      ),
    );
    expect(selectTopPriorityOrders(many, 10)).toHaveLength(10);
  });
});
