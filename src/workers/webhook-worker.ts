import type { Pool, PoolClient } from "pg";
import type { SePayPayload } from "../services/payload-mapper.js";
import {
  sendWebhook,
  type FetchImplementation,
  type SendWebhookResult,
} from "../services/webhook-sender.js";

interface ClaimedDelivery {
  id: number;
  payload: SePayPayload;
  webhook_url: string;
  api_key: string;
}

export interface WorkerOptions {
  pollIntervalMs?: number;
  batchSize?: number;
  timeoutMs?: number;
  staleAfterMs?: number;
  retryDelaysMs?: readonly number[];
  maxResponseBytes?: number;
  maxAttempts?: number;
  fetchImplementation?: FetchImplementation;
}

const DEFAULT_RETRY_DELAYS = [5_000, 15_000, 30_000] as const;

export class WebhookWorker {
  private readonly pollIntervalMs: number;
  private readonly batchSize: number;
  private readonly timeoutMs: number;
  private readonly staleAfterMs: number;
  private readonly retryDelaysMs: readonly number[];
  private readonly maxAttempts: number;
  private readonly maxResponseBytes: number;
  private readonly fetchImplementation: FetchImplementation;
  private timer?: NodeJS.Timeout;
  private polling = false;

  constructor(
    private readonly database: Pool,
    options: WorkerOptions = {},
  ) {
    this.pollIntervalMs = options.pollIntervalMs ?? 1_000;
    this.batchSize = options.batchSize ?? 10;
    this.timeoutMs = options.timeoutMs ?? 5_000;
    this.staleAfterMs = options.staleAfterMs ?? 60_000;
    this.retryDelaysMs = options.retryDelaysMs ?? DEFAULT_RETRY_DELAYS;
    this.maxAttempts = options.maxAttempts ?? this.retryDelaysMs.length + 1;
    this.maxResponseBytes = options.maxResponseBytes ?? 4_096;
    this.fetchImplementation = options.fetchImplementation ?? fetch;
  }

  /** Recovers abandoned leases before polling, so a process crash cannot strand a delivery. */
  async start(): Promise<void> {
    await this.recoverStaleDeliveries();
    await this.tick();
    this.timer = setInterval(() => void this.tick(), this.pollIntervalMs);
  }

  /** Stops new polls and waits for the active poll before the database pool closes. */
  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    while (this.polling)
      await new Promise((resolve) => setTimeout(resolve, 10));
  }

  private async tick(): Promise<void> {
    if (this.polling) return;
    this.polling = true;
    try {
      await this.runOnce();
    } catch (error) {
      console.error(
        "Webhook worker poll failed",
        error instanceof Error ? error.message : error,
      );
    } finally {
      this.polling = false;
    }
  }

  /** Claims work with a conditional update and commits that lease before any network request. */
  async claimDueDeliveries(): Promise<ClaimedDelivery[]> {
    const result = await this.database.query<ClaimedDelivery>(
      `WITH candidates AS (
         SELECT id FROM webhook_deliveries
         WHERE status IN ('pending', 'retrying') AND next_attempt_at <= NOW()
         ORDER BY next_attempt_at, id
         LIMIT $1
       )
       UPDATE webhook_deliveries d
       SET status = 'processing', processing_started_at = NOW(), updated_at = NOW()
       FROM candidates c, webhooks w
       WHERE d.id = c.id
         AND d.status IN ('pending', 'retrying')
         AND d.next_attempt_at <= NOW()
         AND w.id = d.webhook_id
       RETURNING d.id, d.payload, w.url AS webhook_url, w.api_key`,
      [this.batchSize],
    );
    return result.rows;
  }

  async runOnce(): Promise<number> {
    const deliveries = await this.claimDueDeliveries();
    await Promise.all(
      deliveries.map((delivery) => this.processDelivery(delivery)),
    );
    return deliveries.length;
  }

  private async startAttempt(
    client: PoolClient,
    deliveryId: number,
    payload: SePayPayload,
  ): Promise<{ attemptId: number; cycleAttemptCount: number }> {
    await client.query("BEGIN");
    try {
      const delivery = await client.query<{ cycle_attempt_count: number }>(
        `SELECT cycle_attempt_count FROM webhook_deliveries
         WHERE id = $1 AND status = 'processing' FOR UPDATE`,
        [deliveryId],
      );
      if (!delivery.rows[0])
        throw new Error("Delivery lease is no longer active");

      const sequence = await client.query<{ attempt_number: number }>(
        `SELECT COALESCE(MAX(attempt_number), 0) + 1 AS attempt_number
         FROM webhook_attempts WHERE delivery_id = $1`,
        [deliveryId],
      );
      const attempt = await client.query<{ id: number }>(
        `INSERT INTO webhook_attempts
           (delivery_id, attempt_number, request_payload)
         VALUES ($1, $2, $3::jsonb) RETURNING id`,
        [deliveryId, sequence.rows[0]!.attempt_number, JSON.stringify(payload)],
      );
      const cycleAttemptCount = delivery.rows[0].cycle_attempt_count + 1;
      await client.query(
        `UPDATE webhook_deliveries
         SET attempt_count = attempt_count + 1,
             cycle_attempt_count = $2, updated_at = NOW()
         WHERE id = $1`,
        [deliveryId, cycleAttemptCount],
      );
      await client.query("COMMIT");
      return { attemptId: attempt.rows[0]!.id, cycleAttemptCount };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  }

  /** Persists the attempt and delivery transition atomically after the HTTP call completes. */
  private async finishAttempt(
    attemptId: number,
    deliveryId: number,
    cycleAttemptCount: number,
    result: SendWebhookResult,
  ): Promise<void> {
    const client = await this.database.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `UPDATE webhook_attempts
         SET response_status = $2, response_body = $3, error_message = $4,
             finished_at = NOW()
         WHERE id = $1`,
        [
          attemptId,
          result.responseStatus,
          result.responseBody,
          result.errorMessage,
        ],
      );

      if (result.success) {
        await client.query(
          `UPDATE webhook_deliveries
           SET status = 'delivered', delivered_at = NOW(), last_error = NULL,
               processing_started_at = NULL, updated_at = NOW()
           WHERE id = $1 AND status = 'processing'`,
          [deliveryId],
        );
      } else if (cycleAttemptCount >= this.maxAttempts) {
        await client.query(
          `UPDATE webhook_deliveries
           SET status = 'failed', last_error = $2, processing_started_at = NULL,
               updated_at = NOW()
           WHERE id = $1 AND status = 'processing'`,
          [deliveryId, result.errorMessage],
        );
      } else {
        const delay = this.retryDelaysMs[cycleAttemptCount - 1] ?? 0;
        await client.query(
          `UPDATE webhook_deliveries
           SET status = 'retrying', last_error = $2, processing_started_at = NULL,
               next_attempt_at = NOW() + ($3 * INTERVAL '1 millisecond'), updated_at = NOW()
           WHERE id = $1 AND status = 'processing'`,
          [deliveryId, result.errorMessage, delay],
        );
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  private async processDelivery(delivery: ClaimedDelivery): Promise<void> {
    const client = await this.database.connect();
    let attempt: { attemptId: number; cycleAttemptCount: number };
    try {
      attempt = await this.startAttempt(client, delivery.id, delivery.payload);
    } finally {
      client.release();
    }

    const result = await sendWebhook(
      {
        url: delivery.webhook_url,
        apiKey: delivery.api_key,
        payload: delivery.payload,
        timeoutMs: this.timeoutMs,
        maxResponseBytes: this.maxResponseBytes,
      },
      this.fetchImplementation,
    );
    await this.finishAttempt(
      attempt.attemptId,
      delivery.id,
      attempt.cycleAttemptCount,
      result,
    );
  }

  /** Converts expired processing leases to retrying and closes unfinished attempt records. */
  async recoverStaleDeliveries(): Promise<number> {
    const client = await this.database.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `UPDATE webhook_attempts a
         SET error_message = COALESCE(a.error_message, 'Worker lease expired'),
             finished_at = COALESCE(a.finished_at, NOW())
         FROM webhook_deliveries d
         WHERE a.delivery_id = d.id AND a.finished_at IS NULL
           AND d.status = 'processing'
           AND d.processing_started_at < NOW() - ($1 * INTERVAL '1 millisecond')`,
        [this.staleAfterMs],
      );
      const recovered = await client.query(
        `UPDATE webhook_deliveries
         SET status = 'retrying', next_attempt_at = NOW(),
             last_error = 'Worker lease expired', processing_started_at = NULL,
             updated_at = NOW()
         WHERE status = 'processing'
           AND processing_started_at < NOW() - ($1 * INTERVAL '1 millisecond')
         RETURNING id`,
        [this.staleAfterMs],
      );
      await client.query("COMMIT");
      return recovered.rowCount ?? 0;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}
