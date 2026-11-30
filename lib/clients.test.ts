import { describe, expect, it } from "vitest";
import { escapeSearch, looksLikePhone, phoneKey } from "@/lib/clients";

describe("phoneKey", () => {
  it("gives the same key whatever the way the number is written", () => {
    const expected = "775314338";
    expect(phoneKey("775314338")).toBe(expected);
    expect(phoneKey("77 531 43 38")).toBe(expected);
    expect(phoneKey("+221 77 531 43 38")).toBe(expected);
    expect(phoneKey("00221775314338")).toBe(expected);
  });

  it("returns null when there is nothing usable", () => {
    expect(phoneKey(null)).toBeNull();
    expect(phoneKey("")).toBeNull();
    expect(phoneKey("abc")).toBeNull();
    expect(phoneKey("123")).toBeNull();
  });
});

describe("looksLikePhone", () => {
  it("recognises phone-like searches", () => {
    expect(looksLikePhone("77 531")).toBe(true);
    expect(looksLikePhone("+221 77")).toBe(true);
  });

  it("does not take names or plates for phone numbers", () => {
    expect(looksLikePhone("Diop")).toBe(false);
    expect(looksLikePhone("AA482YV")).toBe(false);
  });
});

describe("escapeSearch", () => {
  it("keeps wildcards and list separators from changing the search", () => {
    expect(escapeSearch("100%")).toBe("100\\%");
    expect(escapeSearch("a_b")).toBe("a\\_b");
    expect(escapeSearch("a,b)")).toBe("a b ");
    expect(escapeSearch("  Diop ")).toBe("Diop");
  });
});
