import { describe, expect, it } from "vitest";
import { assertWebhookTargetAllowed } from "../../src/services/webhook-target.js";

describe("assertWebhookTargetAllowed", () => {
  it.each([
    "http://localhost:3000/hook",
    "http://127.0.0.1/hook",
    "http://10.0.0.1/hook",
    "http://[::1]/hook",
  ])("blocks a private literal target when disabled: %s", (url) => {
    expect(() => assertWebhookTargetAllowed(url, false)).toThrow(
      "Private webhook targets are disabled",
    );
  });

  it("allows public and explicitly enabled development targets", () => {
    expect(() =>
      assertWebhookTargetAllowed("https://example.com/hook", false),
    ).not.toThrow();
    expect(() =>
      assertWebhookTargetAllowed("http://127.0.0.1/hook", true),
    ).not.toThrow();
  });
});
