import { describe, expect, it } from "vitest";
import { extractPaymentCode } from "../../src/services/payment-code.js";

describe("extractPaymentCode", () => {
  it.each([
    ["DH123456 thanh toan", "DH123456"],
    ["noi dung dh12345678", "DH12345678"],
    ["ma dh999999 ket thuc", "DH999999"],
  ])("extracts and normalizes %s", (content, expected) => {
    expect(extractPaymentCode(content)).toBe(expected);
  });

  it("accepts an injected payment-code regex", () => {
    expect(extractPaymentCode("invoice inv-1234", "\\bINV-[0-9]{4}\\b")).toBe(
      "INV-1234",
    );
  });

  it.each(["khong co ma", "DH12345", "DH123456789", "ADH123456", "DH123456A"])(
    "returns null for invalid content: %s",
    (content) => {
      expect(extractPaymentCode(content)).toBeNull();
    },
  );
});
