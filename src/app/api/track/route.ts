import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { toCustomerStatusView } from "@/lib/domain/customerView";
import {
  normalizeEmail,
  normalizeReference,
  trackBodySchema,
} from "@/lib/validation";

const GENERIC_NOT_FOUND =
  "We couldn't find an order matching that reference and email address.";

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Please submit a valid reference and email address." },
      { status: 400 },
    );
  }

  const parsed = trackBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input." },
      { status: 400 },
    );
  }

  const reference = normalizeReference(parsed.data.reference);
  const emailNorm = normalizeEmail(parsed.data.email);

  // Match on BOTH reference and normalized email so we never confirm whether
  // a reference exists to someone with the wrong email (prevents enumeration).
  const order = await prisma.order.findFirst({
    where: { reference, emailNorm },
  });

  if (!order) {
    return NextResponse.json({ error: GENERIC_NOT_FOUND }, { status: 404 });
  }

  return NextResponse.json({ order: toCustomerStatusView(order) });
}
