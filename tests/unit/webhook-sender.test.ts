import { describe, expect, it } from "vitest";
import { sendWebhook } from "../../src/services/webhook-sender.js";

const payload = {
  id: 1,
  gateway: "TEST",
  transactionDate: "2026-08-06 11:08:33",
  accountNumber: "1",
  subAccount: "",
  code: null,
  content: "test",
  transferType: "in" as const,
  description: "",
  transferAmount: 1,
  accumulated: 1,
  referenceCode: "R1",
};

describe("sendWebhook", () => {
  it("honors an injected response-body limit", async () => {
    const result = await sendWebhook(
      {
        url: "https://receiver.test/hook",
        apiKey: "secret",
        payload,
        timeoutMs: 100,
        maxResponseBytes: 128,
      },
      async () => new Response("x".repeat(1_000), { status: 200 }),
    );

    expect(result.success).toBe(true);
    expect(result.responseBody).toHaveLength(128);
  });
});
