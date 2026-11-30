import { describe, expect, it } from "vitest";
import {
  daysInMonthOf,
  elapsedDays,
  paceOf,
  targetOf,
} from "@/lib/payroll/objectives";

describe("targetOf", () => {
  it("is 500 000 F unless an objective was set for the commercial", () => {
    expect(targetOf({}, "u-1")).toBe(500_000);
    expect(targetOf({ "u-1": 800_000 }, "u-1")).toBe(800_000);
    expect(targetOf({ "u-1": 800_000 }, "u-2")).toBe(500_000);
  });

  it("ignores a zero objective (nothing really set)", () => {
    expect(targetOf({ "u-1": 0 }, "u-1")).toBe(500_000);
  });
});

describe("calendar", () => {
  it("counts the days of a month", () => {
    expect(daysInMonthOf("2026-11")).toBe(30);
    expect(daysInMonthOf("2026-12")).toBe(31);
    expect(daysInMonthOf("2028-02")).toBe(29);
  });

  it("counts the days gone by", () => {
    const today = new Date(2026, 10, 18); // 18 November 2026
    expect(elapsedDays("2026-11", today)).toBe(18);
    expect(elapsedDays("2026-10", today)).toBe(31);
    expect(elapsedDays("2026-12", today)).toBe(0);
  });
});

describe("paceOf", () => {
  // Objective 500 000 over a 30-day month; halfway = 250 000 expected.
  it("is reached as soon as the objective is met", () => {
    expect(paceOf(500_000, 500_000, 10, 30)).toBe("reached");
    expect(paceOf(900_000, 500_000, 3, 30)).toBe("reached");
  });

  it("does not judge in the first days of the month", () => {
    expect(paceOf(0, 500_000, 4, 30)).toBe("on_track");
  });

  it("is late when well below the expected production", () => {
    expect(paceOf(100_000, 500_000, 15, 30)).toBe("late"); // expected 250 000
    expect(paceOf(0, 500_000, 10, 30)).toBe("late");
  });

  it("is on track within a quarter of the expected production", () => {
    expect(paceOf(200_000, 500_000, 15, 30)).toBe("on_track"); // 80 % of 250 000
    expect(paceOf(250_000, 500_000, 15, 30)).toBe("on_track");
  });

  it("is ahead when 10 % or more over the expected production", () => {
    expect(paceOf(300_000, 500_000, 15, 30)).toBe("ahead"); // 120 %
  });

  it("is late once the month is over and the objective was missed", () => {
    expect(paceOf(450_000, 500_000, 30, 30)).toBe("late");
    expect(paceOf(450_000, 500_000, 31, 30)).toBe("late");
  });
});
