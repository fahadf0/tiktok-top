import { describe, expect, it } from "vitest";
import { csvCell } from "@/lib/csv";
import { safeNext } from "@/lib/i18n";
import { toMajorString, toMinor } from "@/lib/money";
import { marginPercent, priceFromMargin, quote } from "@/lib/pricing";
import { parsePost, parseUsername, shortLink } from "@/lib/tiktok-url";
import { redact } from "@/server/api-log";
import { decrypt, encrypt } from "@/server/crypto";
import { newOrderNumber } from "@/server/orders";

describe("money", () => {
  it("round-trips without float drift", () => {
    expect(toMinor("1,250.5", "SAR")).toBe(125050);
    expect(toMinor(0.29, "SAR")).toBe(29);
    expect(toMinor("1.005", "KWD")).toBe(1005);
    expect(toMajorString(5, "SAR")).toBe("0.05");
    expect(toMajorString(1005, "KWD")).toBe("1.005");
  });
  it.each(["", "-5", "1.005", "abc", "1e9", "99999999999"])("rejects %s", (v) => expect(toMinor(v, "SAR")).toBeNull());
});

describe("pricing", () => {
  const s = { unitCost: 2000, unitPrice: 5000, minQuantity: 1, maxQuantity: 10, usesBudget: true, minBudget: 20000, maxBudget: 100000, budgetFeeBps: 1500 };
  it("adds service price, budget and fee", () => {
    expect(quote(s, 2, 20000)).toEqual({ ok: true, quote: { quantity: 2, budget: 20000, subtotal: 10000, budgetFee: 3000, total: 33000, cost: 24000 } });
  });
  it("enforces limits", () => {
    expect(quote(s, 0, 20000)).toMatchObject({ error: "quantity" });
    expect(quote(s, 1.5, 20000)).toMatchObject({ error: "quantity" });
    expect(quote(s, NaN, 20000)).toMatchObject({ error: "quantity" });
    expect(quote(s, 1, 19999)).toMatchObject({ error: "budget" });
  });
  it("ignores a budget the service does not use", () => {
    expect(quote({ ...s, usesBudget: false }, 1, 99999)).toMatchObject({ quote: { budget: 0, total: 5000 } });
  });
  it("converts margin both ways", () => {
    expect(priceFromMargin(2000, 150)).toBe(5000);
    expect(marginPercent(2000, 5000)).toBe(150);
    expect(marginPercent(0, 5000)).toBeNull();
  });
});

describe("TikTok links", () => {
  it.each([["@Some.User_1", "some.user_1"], ["name", "name"], ["https://www.tiktok.com/@name?lang=ar", "name"], ["tiktok.com/@name/video/7123456789012345678", "name"]])("reads %s", (i, o) => expect(parseUsername(i)).toBe(o));
  it.each(["", "a b", "https://evil.com/@name", "https://www.tiktok.com.evil.com/@name", "https://x@www.tiktok.com/@name", "javascript:alert(1)", "name."])("rejects %s", (i) => expect(parseUsername(i)).toBeNull());
  it("normalises posts", () => {
    expect(parsePost("https://m.tiktok.com/@Name/video/7123456789012345678?x=1")).toEqual({ username: "name", postId: "7123456789012345678", url: "https://www.tiktok.com/@name/video/7123456789012345678" });
    expect(parsePost("https://evil.com/@name/video/7123456789012345678")).toBeNull();
  });
  it("only follows TikTok share hosts", () => {
    expect(shortLink("https://vm.tiktok.com/ZM123/?a=1")).toBe("https://vm.tiktok.com/ZM123/");
    expect(shortLink("http://169.254.169.254/t/x")).toBeNull();
  });
});

describe("safety helpers", () => {
  it.each(["//evil.com", "/\\evil.com", "https://evil.com", "/a\nb", "/a\\b"])("refuses redirect to %s", (v) => expect(safeNext(v, "/x")).toBe("/x"));
  it("allows local paths", () => expect(safeNext("/en/order?u=a", "/x")).toBe("/en/order?u=a"));
  it("encrypts with a fresh IV and detects tampering", () => {
    const a = encrypt("secret");
    expect(a).not.toBe(encrypt("secret"));
    expect(decrypt(a)).toBe("secret");
    const parts = a.split(".");
    parts[3] = Buffer.from("other!").toString("base64url");
    expect(() => decrypt(parts.join("."))).toThrow();
  });
  it("redacts secrets and personal data at any depth", () => {
    expect(redact({ a: { access_token: "x", customer: { email: "a@b.c" } }, status: "ok" })).toEqual({ a: { access_token: "[redacted]", customer: { email: "[redacted]" } }, status: "ok" });
  });
  it("defuses spreadsheet formulas", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell('a"b')).toBe('"a""b"');
    expect(csvCell(-5)).toBe("-5");
  });
  it("makes readable, distinct order numbers", () => {
    const set = new Set(Array.from({ length: 500 }, () => newOrderNumber()));
    expect(set.size).toBe(500);
    expect([...set][0]).toMatch(/^TT-\d{6}-[2-9A-HJKMNP-Z]{6}$/);
  });
});
