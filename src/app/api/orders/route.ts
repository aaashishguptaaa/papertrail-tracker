import { NextRequest, NextResponse } from "next/server";
import { listEnrichedOrders } from "@/lib/ordersService";
import { selectTopPriorityOrders } from "@/lib/domain/priority";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const stageFilter = searchParams.get("stage")?.trim().toUpperCase() || "";
    const riskFilter = searchParams.get("risk")?.trim().toUpperCase() || "";
    const query = searchParams.get("q")?.trim().toLowerCase() || "";
    const view = searchParams.get("view")?.trim().toLowerCase() || "all";

    const { today, orders } = await listEnrichedOrders();

    // Summary counts always reflect the full dataset so ops lead sees the real picture
    const summary = {
      total: orders.length,
      open: orders.filter((o) => o.stage !== "DELIVERED").length,
      late: orders.filter((o) => o.riskStatus === "LATE").length,
      atRisk: orders.filter((o) => o.riskStatus === "AT_RISK").length,
      onHold: orders.filter((o) => o.stage === "ON_HOLD").length,
      delivered: orders.filter((o) => o.stage === "DELIVERED").length,
    };

    if (view === "priority") {
      const priorityOrders = selectTopPriorityOrders(orders);
      return NextResponse.json({ today, summary, orders: priorityOrders });
    }

    let filtered = orders;

    if (stageFilter && stageFilter !== "ALL") {
      filtered = filtered.filter((o) => o.stage === stageFilter);
    }

    if (riskFilter && riskFilter !== "ALL") {
      if (riskFilter === "LATE_OR_AT_RISK") {
        filtered = filtered.filter(
          (o) => o.riskStatus === "LATE" || o.riskStatus === "AT_RISK",
        );
      } else {
        filtered = filtered.filter((o) => o.riskStatus === riskFilter);
      }
    }

    if (query) {
      filtered = filtered.filter(
        (o) =>
          o.reference.toLowerCase().includes(query) ||
          o.customerName.toLowerCase().includes(query) ||
          o.emailNorm.includes(query),
      );
    }

    // Default sort: late first, then at risk, then on track, then delivered, then dueDate
    const riskOrder: Record<string, number> = {
      LATE: 0,
      AT_RISK: 1,
      ON_TRACK: 2,
      DELIVERED: 3,
    };
    filtered = [...filtered].sort((a, b) => {
      const rDiff = (riskOrder[a.riskStatus] ?? 9) - (riskOrder[b.riskStatus] ?? 9);
      if (rDiff !== 0) return rDiff;
      if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      return a.reference.localeCompare(b.reference);
    });

    return NextResponse.json({ today, summary, orders: filtered });
  } catch (err) {
    console.error("GET /api/orders failed:", err);
    return NextResponse.json(
      { error: "Failed to load orders." },
      { status: 500 },
    );
  }
}
