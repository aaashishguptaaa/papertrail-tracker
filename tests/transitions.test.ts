import { describe, expect, it } from "vitest";
import {
  validateAdvanceStage,
  validatePutOnHold,
  validateResumeHold,
} from "@/lib/domain/transitions";

describe("order stage transitions", () => {
  it("advances one stage at a time in order", () => {
    expect(validateAdvanceStage({ stage: "RECEIVED", heldFrom: null })).toEqual({
      ok: true,
      fromStage: "RECEIVED",
      toStage: "DOCS_CHECKED",
      reason: null,
    });
    expect(validateAdvanceStage({ stage: "ISSUED", heldFrom: null })).toEqual({
      ok: true,
      fromStage: "ISSUED",
      toStage: "DELIVERED",
      reason: null,
    });
  });

  it("rejects skipping a stage or moving backwards via API targetStage", () => {
    const skip = validateAdvanceStage(
      { stage: "RECEIVED", heldFrom: null },
      "SUBMITTED",
    );
    expect(skip.ok).toBe(false);
    if (!skip.ok) expect(skip.code).toBe("INVALID_STAGE_TRANSITION");

    const back = validateAdvanceStage(
      { stage: "SUBMITTED", heldFrom: null },
      "DOCS_CHECKED",
    );
    expect(back.ok).toBe(false);
  });

  it("rejects advancing past DELIVERED or while ON_HOLD", () => {
    const delivered = validateAdvanceStage({ stage: "DELIVERED", heldFrom: null });
    expect(delivered.ok).toBe(false);
    if (!delivered.ok) expect(delivered.code).toBe("ALREADY_DELIVERED");

    const held = validateAdvanceStage({ stage: "ON_HOLD", heldFrom: "RECEIVED" });
    expect(held.ok).toBe(false);
    if (!held.ok) expect(held.code).toBe("ORDER_ON_HOLD");
  });
});

describe("hold and resume rules", () => {
  it("requires a non-empty reason to put an order on hold", () => {
    expect(validatePutOnHold({ stage: "RECEIVED", heldFrom: null }, "").ok).toBe(false);
    expect(validatePutOnHold({ stage: "RECEIVED", heldFrom: null }, "   ").ok).toBe(false);

    const ok = validatePutOnHold(
      { stage: "SUBMITTED", heldFrom: null },
      "  Missing stamp  ",
    );
    expect(ok).toEqual({
      ok: true,
      fromStage: "SUBMITTED",
      toStage: "ON_HOLD",
      reason: "Missing stamp",
    });
  });

  it("rejects holding DELIVERED or already ON_HOLD orders", () => {
    const delivered = validatePutOnHold(
      { stage: "DELIVERED", heldFrom: null },
      "Customer request",
    );
    expect(delivered.ok).toBe(false);
    if (!delivered.ok) expect(delivered.code).toBe("CANNOT_HOLD_DELIVERED");

    const alreadyHeld = validatePutOnHold(
      { stage: "ON_HOLD", heldFrom: "RECEIVED" },
      "Duplicate hold",
    );
    expect(alreadyHeld.ok).toBe(false);
    if (!alreadyHeld.ok) expect(alreadyHeld.code).toBe("ALREADY_ON_HOLD");
  });

  it("resumes an ON_HOLD order back to the exact stage it left", () => {
    const resumed = validateResumeHold({
      stage: "ON_HOLD",
      heldFrom: "DOCS_CHECKED",
    });
    expect(resumed).toEqual({
      ok: true,
      fromStage: "ON_HOLD",
      toStage: "DOCS_CHECKED",
      reason: "Resumed to Documents checked",
    });
  });

  it("rejects resuming an order that is not ON_HOLD or has invalid heldFrom", () => {
    expect(validateResumeHold({ stage: "SUBMITTED", heldFrom: null }).ok).toBe(false);
    expect(validateResumeHold({ stage: "ON_HOLD", heldFrom: null }).ok).toBe(false);
    expect(validateResumeHold({ stage: "ON_HOLD", heldFrom: "DELIVERED" }).ok).toBe(false);
  });
});
