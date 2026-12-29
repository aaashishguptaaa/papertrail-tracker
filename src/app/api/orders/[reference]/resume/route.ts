import { NextRequest, NextResponse } from "next/server";
import { getToday } from "@/lib/config";
import { prisma } from "@/lib/db";
import { validateResumeHold } from "@/lib/domain/transitions";
import { getOrderDetail } from "@/lib/ordersService";
import { normalizeReference, resumeBodySchema } from "@/lib/validation";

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

  const parsed = resumeBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        error: parsed.error.issues[0]?.message ?? "Invalid request payload.",
      },
      { status: 400 },
    );
  }

  const { actorName } = parsed.data;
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

    const decision = validateResumeHold(current);
    if (!decision.ok) {
      return decision;
    }

    const updated = await tx.order.updateMany({
      where: { id: current.id, stage: "ON_HOLD" },
      data: {
        stage: decision.toStage,
        heldFrom: null,
        holdReason: null,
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
        action: "RESUMED",
        fromStage: "ON_HOLD",
        toStage: decision.toStage,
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
