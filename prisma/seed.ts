import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

interface RawOrder {
  reference: string;
  customerName: string;
  email: string;
  service: string;
  receivedOn: string;
  stage: string;
  stageSince: string;
  neededBy: string | null;
  heldFrom: string | null;
  holdReason: string | null;
}

async function main() {
  const filePath = path.join(process.cwd(), "orders.json");
  const raw = JSON.parse(fs.readFileSync(filePath, "utf-8")) as RawOrder[];

  let created = 0;
  let skipped = 0;

  for (const row of raw) {
    const trimmedEmail = row.email.trim();
    const emailNorm = trimmedEmail.toLowerCase();
    const reference = row.reference.trim().toUpperCase();

    const existing = await prisma.order.findUnique({ where: { reference } });
    if (existing) {
      skipped += 1;
      continue;
    }

    await prisma.$transaction(async (tx) => {
      const order = await tx.order.create({
        data: {
          reference,
          customerName: row.customerName.trim(),
          email: trimmedEmail,
          emailNorm,
          service: row.service,
          receivedOn: row.receivedOn,
          stage: row.stage,
          stageSince: row.stageSince,
          neededBy: row.neededBy,
          heldFrom: row.heldFrom,
          holdReason: row.holdReason ? row.holdReason.trim() : null,
        },
      });

      await tx.orderHistory.create({
        data: {
          orderId: order.id,
          action: "IMPORTED",
          fromStage: null,
          toStage: row.stage,
          reason:
            row.stage === "ON_HOLD" && !row.holdReason
              ? "Imported from sample data (no hold reason recorded)"
              : "Imported from sample data",
          actorName: "System (seed)",
          changedAt: new Date(`${row.stageSince}T09:00:00.000Z`),
        },
      });
    });

    created += 1;
  }

  console.log(`Seed complete: ${created} created, ${skipped} already existed.`);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
