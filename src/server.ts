import { createApp } from "./app.js";
import { pool } from "./config/database.js";
import { env } from "./config/env.js";
import { WebhookWorker } from "./workers/webhook-worker.js";

const worker = env.WORKER_ENABLED
  ? new WebhookWorker(pool, {
      pollIntervalMs: env.WORKER_POLL_INTERVAL_MS,
      batchSize: env.WORKER_BATCH_SIZE,
      timeoutMs: env.WEBHOOK_TIMEOUT_MS,
      maxResponseBytes: env.WEBHOOK_MAX_RESPONSE_BYTES,
      retryDelaysMs: env.WEBHOOK_RETRY_DELAYS_SECONDS.map(
        (seconds) => seconds * 1_000,
      ),
      staleAfterMs: env.PROCESSING_STALE_AFTER_MS,
    })
  : undefined;

const server = createApp().listen(env.PORT, () => {
  console.log(`SePay sandbox API listening on port ${env.PORT}`);
  void worker?.start().catch((error) => {
    console.error(
      "Webhook worker failed to start",
      error instanceof Error ? error.message : error,
    );
  });
});

async function shutdown(signal: string) {
  await worker?.stop();
  console.log(`Received ${signal}, shutting down`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
