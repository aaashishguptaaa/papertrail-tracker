import { NextResponse } from "next/server";
import { getOrderDetail } from "@/lib/ordersService";

export async function GET(
  _request: Request,
  context: { params: Promise<{ reference: string }> },
) {
  try {
    const { reference } = await context.params;
    const detail = await getOrderDetail(reference);

    if (!detail) {
      return NextResponse.json(
        { error: `Order "${reference.toUpperCase()}" was not found.` },
        { status: 404 },
      );
    }

    return NextResponse.json(detail);
  } catch (err) {
    console.error("GET /api/orders/[reference] failed:", err);
    return NextResponse.json(
      { error: "Failed to load order details." },
      { status: 500 },
    );
  }
}
