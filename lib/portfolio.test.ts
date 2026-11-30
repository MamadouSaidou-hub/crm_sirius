import { describe, expect, it } from "vitest";
import {
  addDaysIso,
  addMonthsIso,
  coverageOf,
  daysUntil,
  telUrl,
  todayIso,
  urgencyOf,
  whatsappUrl,
} from "@/lib/portfolio";

describe("dates", () => {
  it("formats today in the local calendar", () => {
    expect(todayIso(new Date(2026, 10, 30))).toBe("2026-11-30");
    expect(todayIso(new Date(2027, 0, 5))).toBe("2027-01-05");
  });

  it("adds days across month and year ends", () => {
    expect(addDaysIso("2026-11-30", 30)).toBe("2026-12-30");
    expect(addDaysIso("2026-12-20", 30)).toBe("2027-01-19");
    expect(addDaysIso("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("adds months, clamping the day", () => {
    expect(addMonthsIso("2026-11-27", 120)).toBe("2036-11-27");
    expect(addMonthsIso("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonthsIso("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonthsIso("2026-11-15", 3)).toBe("2027-02-15");
  });

  it("counts the days until a date", () => {
    expect(daysUntil("2026-12-10", "2026-11-30")).toBe(10);
    expect(daysUntil("2026-11-30", "2026-11-30")).toBe(0);
    expect(daysUntil("2026-11-25", "2026-11-30")).toBe(-5);
  });
});

describe("coverage and urgency", () => {
  it("judges coverage by the latest end date", () => {
    expect(coverageOf(null, "2026-11-30")).toBe("none");
    expect(coverageOf("2026-11-29", "2026-11-30")).toBe("expired");
    expect(coverageOf("2026-11-30", "2026-11-30")).toBe("active");
    expect(coverageOf("2027-05-01", "2026-11-30")).toBe("active");
  });

  it("ranks renewals by how close they are", () => {
    expect(urgencyOf(0)).toBe("urgent");
    expect(urgencyOf(7)).toBe("urgent");
    expect(urgencyOf(8)).toBe("soon");
    expect(urgencyOf(15)).toBe("soon");
    expect(urgencyOf(16)).toBe("normal");
  });
});

describe("contact links", () => {
  it("builds WhatsApp and phone links from any way of writing the number", () => {
    expect(whatsappUrl("77 531 43 38")).toBe("https://wa.me/221775314338");
    expect(whatsappUrl("+221 77 531 43 38")).toBe("https://wa.me/221775314338");
    expect(whatsappUrl("00221775314338")).toBe("https://wa.me/221775314338");
    expect(telUrl("775314338")).toBe("tel:+221775314338");
  });

  it("returns null when there is no usable number", () => {
    expect(whatsappUrl(null)).toBeNull();
    expect(whatsappUrl("123")).toBeNull();
    expect(telUrl("")).toBeNull();
  });
});
