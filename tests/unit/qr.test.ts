import { describe, expect, it } from "vitest";
import { buildVietQrUrl, toAsciiDescription } from "../../public/qr.js";

describe("VietQR URL", () => {
  it("requires only account and bank", () => {
    expect(buildVietQrUrl({ bank: "VCB" })).toBeNull();
    expect(buildVietQrUrl({ acc: "1017588888" })).toBeNull();

    const url = new URL(buildVietQrUrl({ acc: "1017588888", bank: "VCB" })!);
    expect(url.origin + url.pathname).toBe("https://vietqr.app/img");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      acc: "1017588888",
      bank: "VCB",
    });
  });

  it("encodes amount, ASCII description, template, optional values, and download", () => {
    const result = buildVietQrUrl(
      {
        acc: "10 17&58",
        bank: "Vietcombank/VCB",
        amount: 500000,
        des: "Đơn hàng #1 & trà sữa",
        template: "standee",
        showinfo: true,
        fullacc: true,
        holder: "NGUYEN VAN A",
        store: "Cửa hàng A&B",
      },
      { download: true },
    );
    const params = new URL(result!).searchParams;
    expect(Object.fromEntries(params)).toEqual({
      acc: "10 17&58",
      bank: "Vietcombank/VCB",
      amount: "500000",
      des: "Don hang #1 & tra sua",
      template: "standee",
      showinfo: "true",
      fullacc: "true",
      holder: "NGUYEN VAN A",
      store: "Cửa hàng A&B",
      download: "true",
    });
    expect(result).toContain("des=Don+hang+%231+%26+tra+sua");
  });
});

describe("Vietnamese QR description normalization", () => {
  it.each([
    ["ĐẶT CỌC đơn hàng 123", "DAT COC don hang 123"],
    ["  chuyển   khoản\nđợt 2  ", "chuyen khoan dot 2"],
    ["Thanh toán 😊", "Thanh toan"],
  ])("normalizes %s", (input, expected) => {
    expect(toAsciiDescription(input)).toBe(expected);
  });
});
