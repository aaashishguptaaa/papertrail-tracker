import { NextRequest, NextResponse } from "next/server";
import { getToday } from "@/lib/config";
import { prisma } from "@/lib/db";
import { validatePutOnHold } from "@/lib/domain/transitions";
import { getOrderDetail } from "@/lib/ordersService";
import { holdBodySchema, normalizeReference } from "@/lib/validation";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ reference: string }> },
) {
  const { reference: rawRef } = await context.params;
  const reference = normalizeReference(rawRef);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { code: "INVALID_JSON", error: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  const parsed = holdBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        error: parsed.error.issues[0]?.message ?? "Invalid request payload.",
      },
      { status: 400 },
    );
  }

  const { actorName, reason } = parsed.data;
  const today = getToday();

  const txResult = await prisma.$transaction(async (tx) => {
    const current = await tx.order.findUnique({ where: { reference } });
    if (!current) {
      return {
        ok: false as const,
        httpStatus: 404 as const,
        code: "ORDER_NOT_FOUND",
        message: `Order "${reference}" was not found.`,
      };
    }

    const decision = validatePutOnHold(current, reason);
    if (!decision.ok) {
      return decision;
    }

    const updated = await tx.order.updateMany({
      where: { id: current.id, stage: current.stage },
      data: {
        stage: "ON_HOLD",
        heldFrom: decision.fromStage,
        holdReason: decision.reason,
        stageSince: today,
      },
    });

    if (updated.count === 0) {
      return {
        ok: false as const,
        httpStatus: 409 as const,
        code: "CONCURRENT_UPDATE",
        message: "Order changed while processing your request. Please refresh and try again.",
      };
    }

    await tx.orderHistory.create({
      data: {
        orderId: current.id,
        action: "PUT_ON_HOLD",
        fromStage: decision.fromStage,
        toStage: "ON_HOLD",
        reason: decision.reason,
        actorName,
      },
    });

    return { ok: true as const };
  });

  if (!txResult.ok) {
    return NextResponse.json(
      { code: txResult.code, error: txResult.message },
      { status: txResult.httpStatus },
    );
  }

  const detail = await getOrderDetail(reference);
  return NextResponse.json(detail);
}
