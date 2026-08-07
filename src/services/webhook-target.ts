import { isIP } from "node:net";
import { AppError } from "../middleware/error-handler.js";

function isPrivateIpv4(address: string): boolean {
  const octets = address.split(".").map(Number);
  const [first, second] = octets;
  return (
    first === 10 ||
    first === 127 ||
    (first === 169 && second === 254) ||
    (first === 172 && second !== undefined && second >= 16 && second <= 31) ||
    (first === 192 && second === 168) ||
    first === 0
  );
}

function isPrivateIpv6(address: string): boolean {
  const normalized = address.toLowerCase();
  return (
    normalized === "::1" ||
    normalized === "::" ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe8") ||
    normalized.startsWith("fe9") ||
    normalized.startsWith("fea") ||
    normalized.startsWith("feb")
  );
}

/** Blocks literal local/private targets when the deployment disables development callbacks. */
export function assertWebhookTargetAllowed(
  value: string,
  allowPrivateTargets: boolean,
): void {
  const target = new URL(value);
  if (!allowPrivateTargets) {
    const host = target.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    const privateHost =
      host === "localhost" ||
      host.endsWith(".localhost") ||
      (isIP(host) === 4 && isPrivateIpv4(host)) ||
      (isIP(host) === 6 && isPrivateIpv6(host));
    if (privateHost) {
      throw new AppError(
        400,
        "PRIVATE_WEBHOOK_TARGET_BLOCKED",
        "Private webhook targets are disabled",
      );
    }
  }
}
