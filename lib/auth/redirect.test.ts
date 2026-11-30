import { describe, expect, it } from "vitest";
import { safeRedirect } from "@/lib/auth/redirect";

describe("safeRedirect", () => {
  it("accepts a path inside the site, with its query string", () => {
    expect(safeRedirect("/payroll")).toBe("/payroll");
    expect(safeRedirect("/prospects?stage=won")).toBe("/prospects?stage=won");
    expect(safeRedirect("/prospects/123/edit")).toBe("/prospects/123/edit");
  });

  it("falls back to the dashboard when there is nothing to follow", () => {
    expect(safeRedirect(null)).toBe("/dashboard");
    expect(safeRedirect(undefined)).toBe("/dashboard");
    expect(safeRedirect("")).toBe("/dashboard");
  });

  it("refuses another site (open redirect)", () => {
    expect(safeRedirect("https://evil.example")).toBe("/dashboard");
    expect(safeRedirect("//evil.example")).toBe("/dashboard");
    expect(safeRedirect("/\\evil.example")).toBe("/dashboard");
    expect(safeRedirect("http:/evil.example")).toBe("/dashboard");
  });

  it("refuses schemes and whitespace tricks", () => {
    expect(safeRedirect("javascript:alert(1)")).toBe("/dashboard");
    expect(safeRedirect("/ //evil.example")).toBe("/dashboard");
    expect(safeRedirect("/\t/evil.example")).toBe("/dashboard");
  });

  it("never loops back to the login page", () => {
    expect(safeRedirect("/login")).toBe("/dashboard");
    expect(safeRedirect("/login?redirect=/payroll")).toBe("/dashboard");
    expect(safeRedirect("/loginfoo")).toBe("/loginfoo");
  });

  it("uses a custom fallback", () => {
    expect(safeRedirect("//evil.example", "/payroll")).toBe("/payroll");
  });
});
