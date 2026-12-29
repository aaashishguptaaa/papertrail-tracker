import { NextRequest, NextResponse } from "next/server";
import { getToday } from "@/lib/config";
import { prisma } from "@/lib/db";
import { validateAdvanceStage } from "@/lib/domain/transitions";
import { getOrderDetail } from "@/lib/ordersService";
import { normalizeReference, transitionBodySchema } from "@/lib/validation";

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

  const parsed = transitionBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        error: parsed.error.issues[0]?.message ?? "Invalid request payload.",
      },
      { status: 400 },
    );
  }

  const { actorName, targetStage } = parsed.data;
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

    const decision = validateAdvanceStage(current, targetStage);
    if (!decision.ok) {
      return decision;
    }

    // Conditional update protects against concurrent double-advances
    const updated = await tx.order.updateMany({
      where: { id: current.id, stage: current.stage },
      data: {
        stage: decision.toStage,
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
        action: "STAGE_ADVANCED",
        fromStage: decision.fromStage,
        toStage: decision.toStage,
        reason: null,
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
