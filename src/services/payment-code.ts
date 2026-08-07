import { env } from "../config/env.js";

/** Extracts the payment code from content so clients cannot supply an inconsistent code. */
export function extractPaymentCode(
  content: string,
  pattern = env.PAYMENT_CODE_REGEX,
): string | null {
  return content.match(new RegExp(pattern, "i"))?.[0]?.toUpperCase() ?? null;
}
