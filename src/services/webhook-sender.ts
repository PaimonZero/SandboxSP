import type { SePayPayload } from "./payload-mapper.js";

export interface SendWebhookInput {
  url: string;
  apiKey: string;
  payload: SePayPayload;
  timeoutMs: number;
  maxResponseBytes?: number;
}

export interface SendWebhookResult {
  success: boolean;
  responseStatus: number | null;
  responseBody: string;
  errorMessage: string | null;
}

export type FetchImplementation = typeof fetch;

function redactSecret(value: string, secret: string): string {
  return secret ? value.replaceAll(secret, "[REDACTED]") : value;
}

/** Reads a bounded response so an untrusted receiver cannot exhaust worker memory or logs. */
async function readLimitedBody(
  response: Response,
  maxResponseBytes: number,
): Promise<string> {
  if (!response.body) return "";

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;

  while (size < maxResponseBytes) {
    const { done, value } = await reader.read();
    if (done) break;
    const remaining = maxResponseBytes - size;
    chunks.push(value.subarray(0, remaining));
    size += Math.min(value.byteLength, remaining);
    if (value.byteLength > remaining || size === maxResponseBytes) {
      await reader.cancel();
      break;
    }
  }

  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(body);
}

/** Sends only the immutable delivery snapshot and never returns or logs authorization data. */
export async function sendWebhook(
  input: SendWebhookInput,
  fetchImplementation: FetchImplementation = fetch,
): Promise<SendWebhookResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), input.timeoutMs);

  try {
    const response = await fetchImplementation(input.url, {
      method: "POST",
      redirect: "manual",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Apikey ${input.apiKey}`,
        "User-Agent": "SePay-Mock-Sandbox/1.0",
      },
      body: JSON.stringify(input.payload),
    });
    const responseBody = redactSecret(
      await readLimitedBody(response, input.maxResponseBytes ?? 4_096),
      input.apiKey,
    );
    const success = response.status >= 200 && response.status <= 299;
    return {
      success,
      responseStatus: response.status,
      responseBody,
      errorMessage: success ? null : `HTTP ${response.status}`,
    };
  } catch (error) {
    const timedOut = controller.signal.aborted;
    const errorMessage = timedOut
      ? `Request timed out after ${input.timeoutMs}ms`
      : error instanceof Error
        ? `Network error: ${error.message}`
        : "Network error";
    return {
      success: false,
      responseStatus: null,
      responseBody: "",
      errorMessage: redactSecret(errorMessage, input.apiKey),
    };
  } finally {
    clearTimeout(timeout);
  }
}
