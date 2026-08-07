import { describe, expect, it } from "vitest";
import { mapTransactionPayload } from "../../src/services/payload-mapper.js";

describe("mapTransactionPayload", () => {
  it("maps the exact SePay field names and primitive types", () => {
    const payload = mapTransactionPayload(
      {
        id: 92704,
        gateway: "Vietcombank",
        transactionDate: new Date("2026-08-06T11:08:33.000Z"),
        accountNumber: "1017588888",
        subAccount: "",
        code: "DH123456",
        content: "DH123456 thanh toan hoa don",
        transferType: "in",
        description: "NGUYEN VAN A chuyen tien",
        transferAmount: 500000,
        accumulated: 100500000,
        referenceCode: "FT260806000001",
      },
      "UTC",
    );

    expect(payload).toEqual({
      id: 92704,
      gateway: "Vietcombank",
      transactionDate: "2026-08-06 11:08:33",
      accountNumber: "1017588888",
      subAccount: "",
      code: "DH123456",
      content: "DH123456 thanh toan hoa don",
      transferType: "in",
      description: "NGUYEN VAN A chuyen tien",
      transferAmount: 500000,
      accumulated: 100500000,
      referenceCode: "FT260806000001",
    });
    expect(Number.isInteger(payload.transferAmount)).toBe(true);
    expect(Number.isInteger(payload.accumulated)).toBe(true);
  });

  it("uses the configured timezone without changing the payload shape", () => {
    const payload = mapTransactionPayload(
      {
        id: 1,
        gateway: "VCB",
        transactionDate: new Date("2026-08-06T11:08:33.000Z"),
        accountNumber: "1",
        subAccount: "",
        code: null,
        content: "none",
        transferType: "in",
        description: "",
        transferAmount: 1,
        accumulated: 1,
        referenceCode: "R1",
      },
      "Asia/Ho_Chi_Minh",
    );
    expect(payload.transactionDate).toBe("2026-08-06 18:08:33");
  });
});
