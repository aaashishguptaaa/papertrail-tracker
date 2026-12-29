import { describe, expect, it } from "vitest";
import {
  addWorkingDays,
  computeDueDate,
  computeRiskStatus,
  detectPossibleDuplicates,
  workingDaysBetween,
} from "@/lib/domain/workingDays";

describe("working-day calculations", () => {
  it("treats the first working day AFTER receivedOn as Day 1", () => {
    // Friday 2027-01-08 -> Day 1 is Mon 11, Day 2 Tue 12, Day 3 Wed 13
    expect(computeDueDate("2027-01-08", "FINGERPRINT")).toBe("2027-01-13");
  });

  it("handles orders received on a weekend (PT-1006: Saturday 2027-01-02)", () => {
    // Day 1 is Mon 2027-01-04 -> 10 working days later is Fri 2027-01-15
    expect(computeDueDate("2027-01-02", "POLICE_CERT")).toBe("2027-01-15");
  });

  it("ignores public holidays per specification (PT-1001, PT-1002, PT-1009)", () => {
    // PT-1001: Thu 2026-12-24 + 10 wd (Dec 25 & Jan 1 counted as working days)
    expect(computeDueDate("2026-12-24", "POLICE_CERT")).toBe("2027-01-07");
    // PT-1002: Thu 2026-12-31 + 7 wd
    expect(computeDueDate("2026-12-31", "APOSTILLE")).toBe("2027-01-11");
    // PT-1009: Wed 2026-12-23 + 10 wd
    expect(computeDueDate("2026-12-23", "POLICE_CERT")).toBe("2027-01-06");
  });

  it("adds 0 working days without shifting the date", () => {
    expect(addWorkingDays("2027-01-11", 0)).toBe("2027-01-11");
  });

  it("counts signed working days across weekends", () => {
    // Mon 2027-01-11 -> Fri 2027-01-08 is -1 working day
    expect(workingDaysBetween("2027-01-11", "2027-01-08")).toBe(-1);
    // Mon 2027-01-11 -> Wed 2027-01-13 is +2 working days
    expect(workingDaysBetween("2027-01-11", "2027-01-13")).toBe(2);
    // Mon 2027-01-11 -> Thu 2027-01-14 is +3 working days
    expect(workingDaysBetween("2027-01-11", "2027-01-14")).toBe(3);
  });
});

describe("risk status rules (today = Mon 2027-01-11)", () => {
  const today = "2027-01-11";

  it("never marks DELIVERED orders as late or at risk (PT-1005)", () => {
    expect(computeRiskStatus("DELIVERED", "2026-12-30", today)).toBe("DELIVERED");
  });

  it("marks overdue non-delivered orders as LATE", () => {
    expect(computeRiskStatus("SUBMITTED", "2027-01-08", today)).toBe("LATE");
    expect(computeRiskStatus("ON_HOLD", "2027-01-06", today)).toBe("LATE");
  });

  it("marks due today or within next 2 working days as AT_RISK", () => {
    expect(computeRiskStatus("DOCS_CHECKED", "2027-01-11", today)).toBe("AT_RISK"); // 0 wd
    expect(computeRiskStatus("RECEIVED", "2027-01-12", today)).toBe("AT_RISK"); // +1 wd
    expect(computeRiskStatus("RECEIVED", "2027-01-13", today)).toBe("AT_RISK"); // +2 wd boundary
  });

  it("marks orders due in 3+ working days as ON_TRACK", () => {
    expect(computeRiskStatus("RECEIVED", "2027-01-14", today)).toBe("ON_TRACK"); // +3 wd
  });
});

describe("duplicate detection", () => {
  it("flags matching emailNorm + service + receivedOn (PT-1007 & PT-1008)", () => {
    const map = detectPossibleDuplicates([
      {
        reference: "PT-1007",
        emailNorm: "priya.nair@example.com",
        service: "FINGERPRINT",
        receivedOn: "2027-01-08",
      },
      {
        reference: "PT-1008",
        emailNorm: "priya.nair@example.com",
        service: "FINGERPRINT",
        receivedOn: "2027-01-08",
      },
      {
        reference: "PT-1003",
        emailNorm: "mei.tanaka@example.com",
        service: "FINGERPRINT",
        receivedOn: "2027-01-07",
      },
    ]);

    expect(map.get("PT-1007")).toEqual(["PT-1008"]);
    expect(map.get("PT-1008")).toEqual(["PT-1007"]);
    expect(map.get("PT-1003")).toBeUndefined();
  });
});
