import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import pg from "pg";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { env } from "../../src/config/env.js";
import { simulateTransaction } from "../../src/services/transaction-service.js";
import { WebhookWorker } from "../../src/workers/webhook-worker.js";
import { insertAccount, insertWebhookAt, prepareDatabase } from "./setup.js";

interface CapturedRequest {
  authorization: string | undefined;
  userAgent: string | undefined;
  payload: Record<string, unknown>;
}

async function startReceiver(
  responder: (
    request: IncomingMessage,
    response: ServerResponse,
  ) => Promise<void> | void,
) {
  const requests: CapturedRequest[] = [];
  const server = createServer(async (incoming, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of incoming) chunks.push(Buffer.from(chunk));
    requests.push({
      authorization: incoming.headers.authorization,
      userAgent: incoming.headers["user-agent"],
      payload: JSON.parse(Buffer.concat(chunks).toString("utf8")),
    });
    await responder(incoming, response);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Receiver did not bind");
  return {
    url: `http://127.0.0.1:${address.port}/webhook`,
    requests,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}

const pool = new pg.Pool({ connectionString: env.DATABASE_URL, max: 10 });

async function queueDelivery(url: string, apiKey = "top-secret-key") {
  const accountId = await insertAccount(pool);
  await insertWebhookAt(pool, url, apiKey);
  const simulation = await simulateTransaction(pool, {
    accountId,
    transferAmount: 500_000,
    content: "DH123456 worker test",
    description: "Worker integration test",
  });
  const delivery = await pool.query<{ id: number; payload: unknown }>(
    "SELECT id, payload FROM webhook_deliveries ORDER BY id DESC LIMIT 1",
  );
  return { ...simulation, delivery: delivery.rows[0]! };
}

function fastWorker(options: { timeoutMs?: number } = {}) {
  return new WebhookWorker(pool, {
    retryDelaysMs: [0, 0, 0],
    timeoutMs: options.timeoutMs ?? 500,
    staleAfterMs: 1_000,
  });
}

describe("webhook worker", () => {
  beforeEach(async () => prepareDatabase(pool));
  afterAll(async () => pool.end());

  it("delivers a snapshot with the required headers and redacts the API key", async () => {
    const receiver = await startReceiver((_request, response) => {
      response.statusCode = 200;
      response.end("accepted worker-secret-value");
    });
    try {
      const secret = "worker-secret-value";
      const queued = await queueDelivery(receiver.url, secret);
      expect(await fastWorker().runOnce()).toBe(1);

      const delivery = await pool.query(
        "SELECT status, attempt_count, payload FROM webhook_deliveries WHERE id = $1",
        [queued.delivery.id],
      );
      const attempt = await pool.query(
        "SELECT * FROM webhook_attempts WHERE delivery_id = $1",
        [queued.delivery.id],
      );
      expect(delivery.rows[0]).toMatchObject({
        status: "delivered",
        attempt_count: 1,
        payload: queued.transaction,
      });
      expect(receiver.requests).toHaveLength(1);
      expect(receiver.requests[0]).toMatchObject({
        authorization: `Apikey ${secret}`,
        userAgent: "SePay-Mock-Sandbox/1.0",
        payload: queued.transaction,
      });
      expect(attempt.rows[0]).toMatchObject({
        attempt_number: 1,
        response_status: 200,
        response_body: "accepted [REDACTED]",
        error_message: null,
        request_payload: queued.transaction,
      });
      expect(JSON.stringify(attempt.rows[0])).not.toContain(secret);
    } finally {
      await receiver.close();
    }
  });

  it("allows concurrent pollers to send a delivery only once", async () => {
    const receiver = await startReceiver(async (_request, response) => {
      await new Promise((resolve) => setTimeout(resolve, 30));
      response.end("ok");
    });
    try {
      const queued = await queueDelivery(receiver.url);
      const workerA = fastWorker();
      const workerB = fastWorker();
      const claimed = await Promise.all([workerA.runOnce(), workerB.runOnce()]);

      expect(claimed.reduce((sum, count) => sum + count, 0)).toBe(1);
      expect(receiver.requests).toHaveLength(1);
      const attempts = await pool.query(
        "SELECT COUNT(*)::int AS count FROM webhook_attempts WHERE delivery_id = $1",
        [queued.delivery.id],
      );
      expect(attempts.rows[0].count).toBe(1);
    } finally {
      await receiver.close();
    }
  });

  it("retries HTTP 500, caps response bodies, and fails after four attempts", async () => {
    const receiver = await startReceiver((_request, response) => {
      response.statusCode = 500;
      response.end("x".repeat(6_000));
    });
    try {
      const queued = await queueDelivery(receiver.url);
      const worker = fastWorker();
      for (let attempt = 0; attempt < 4; attempt += 1) {
        if (attempt === 1) {
          const retrying = await pool.query(
            "SELECT status FROM webhook_deliveries WHERE id = $1",
            [queued.delivery.id],
          );
          expect(retrying.rows[0].status).toBe("retrying");
        }
        expect(await worker.runOnce()).toBe(1);
      }

      const delivery = await pool.query(
        "SELECT status, attempt_count, payload, last_error FROM webhook_deliveries WHERE id = $1",
        [queued.delivery.id],
      );
      const attempts = await pool.query(
        "SELECT * FROM webhook_attempts WHERE delivery_id = $1 ORDER BY attempt_number",
        [queued.delivery.id],
      );
      expect(delivery.rows[0]).toMatchObject({
        status: "failed",
        attempt_count: 4,
        payload: queued.transaction,
        last_error: "HTTP 500",
      });
      expect(attempts.rows.map((row) => row.attempt_number)).toEqual([
        1, 2, 3, 4,
      ]);
      expect(
        attempts.rows.every((row) => row.response_body.length === 4_096),
      ).toBe(true);
      expect(attempts.rows.map((row) => row.request_payload)).toEqual(
        Array.from({ length: 4 }, () => queued.transaction),
      );
      expect(
        receiver.requests.every(
          (item) => item.payload.id === queued.transaction.id,
        ),
      ).toBe(true);
      expect(
        receiver.requests.every(
          (item) =>
            item.payload.referenceCode === queued.transaction.referenceCode,
        ),
      ).toBe(true);
      expect(
        receiver.requests.every(
          (item) =>
            item.payload.transactionDate === queued.transaction.transactionDate,
        ),
      ).toBe(true);
    } finally {
      await receiver.close();
    }
  });

  it("classifies request timeouts and schedules a retry", async () => {
    const receiver = await startReceiver(async (_request, response) => {
      await new Promise((resolve) => setTimeout(resolve, 100));
      response.end("late");
    });
    try {
      const queued = await queueDelivery(receiver.url);
      await fastWorker({ timeoutMs: 10 }).runOnce();
      const state = await pool.query(
        `SELECT d.status, d.last_error, a.error_message, a.response_status
         FROM webhook_deliveries d JOIN webhook_attempts a ON a.delivery_id = d.id
         WHERE d.id = $1`,
        [queued.delivery.id],
      );
      expect(state.rows[0].status).toBe("retrying");
      expect(state.rows[0].last_error).toBe("Request timed out after 10ms");
      expect(state.rows[0].error_message).toBe("Request timed out after 10ms");
      expect(state.rows[0].response_status).toBeNull();
    } finally {
      await receiver.close();
    }
  });

  it("recovers a stale processing lease and closes its unfinished attempt", async () => {
    const queued = await queueDelivery("http://127.0.0.1:1/unreachable");
    await pool.query(
      `UPDATE webhook_deliveries
       SET status = 'processing', processing_started_at = NOW() - INTERVAL '2 minutes',
           attempt_count = 1, cycle_attempt_count = 1
       WHERE id = $1`,
      [queued.delivery.id],
    );
    await pool.query(
      `INSERT INTO webhook_attempts (delivery_id, attempt_number, request_payload)
       VALUES ($1, 1, $2::jsonb)`,
      [queued.delivery.id, JSON.stringify(queued.transaction)],
    );

    expect(await fastWorker().recoverStaleDeliveries()).toBe(1);
    const state = await pool.query(
      `SELECT d.status, d.last_error, a.finished_at, a.error_message
       FROM webhook_deliveries d JOIN webhook_attempts a ON a.delivery_id = d.id
       WHERE d.id = $1`,
      [queued.delivery.id],
    );
    expect(state.rows[0]).toMatchObject({
      status: "retrying",
      last_error: "Worker lease expired",
      error_message: "Worker lease expired",
    });
    expect(state.rows[0].finished_at).toBeInstanceOf(Date);
  });

  it("replays the same delivery and payload with a continuing attempt sequence", async () => {
    const receiver = await startReceiver((_request, response) => {
      response.end("ok");
    });
    try {
      const queued = await queueDelivery(receiver.url);
      const worker = fastWorker();
      await worker.runOnce();

      const api = createApp(pool);
      const listed = await request(api).get(
        "/api/deliveries?status=delivered&limit=20&offset=0",
      );
      expect(listed.status).toBe(200);
      expect(listed.body.deliveries).toHaveLength(1);
      const detail = await request(api).get(
        `/api/deliveries/${queued.delivery.id}`,
      );
      expect(detail.status).toBe(200);
      expect(detail.body.delivery.payload).toEqual(queued.transaction);

      const replayed = await request(createApp(pool)).post(
        `/api/deliveries/${queued.delivery.id}/replay`,
      );
      expect(replayed.status).toBe(200);
      expect(replayed.body.delivery).toMatchObject({
        id: queued.delivery.id,
        transactionId: queued.transaction.id,
        status: "pending",
        payload: queued.transaction,
      });
      await worker.runOnce();

      const attempts = await request(createApp(pool)).get(
        `/api/deliveries/${queued.delivery.id}/attempts`,
      );
      expect(attempts.status).toBe(200);
      expect(
        attempts.body.attempts.map(
          (item: { attemptNumber: number }) => item.attemptNumber,
        ),
      ).toEqual([1, 2]);
      const counts = await pool.query(
        `SELECT
           (SELECT COUNT(*)::int FROM transactions) AS transactions,
           (SELECT COUNT(*)::int FROM webhook_deliveries) AS deliveries`,
      );
      expect(counts.rows[0]).toEqual({ transactions: 1, deliveries: 1 });
      expect(receiver.requests[0]!.payload).toEqual(
        receiver.requests[1]!.payload,
      );
    } finally {
      await receiver.close();
    }
  });

  it("sends a recognizable test payload without changing transaction state", async () => {
    const receiver = await startReceiver((_request, response) => {
      response.end("ok");
    });
    try {
      const webhookId = await insertWebhookAt(
        pool,
        receiver.url,
        "test-endpoint-secret",
      );
      const result = await request(createApp(pool)).post(
        `/api/webhooks/${webhookId}/test`,
      );
      expect(result.status).toBe(200);
      expect(result.body.test.success).toBe(true);
      expect(JSON.stringify(result.body)).not.toContain("test-endpoint-secret");
      expect(receiver.requests[0]).toMatchObject({
        authorization: "Apikey test-endpoint-secret",
        payload: { id: 0, gateway: "TEST" },
      });
      expect(String(receiver.requests[0]!.payload.content)).toContain(
        "SEPAY SANDBOX TEST",
      );
      const counts = await pool.query(
        `SELECT
           (SELECT COUNT(*)::int FROM transactions) AS transactions,
           (SELECT COUNT(*)::int FROM webhook_deliveries) AS deliveries`,
      );
      expect(counts.rows[0]).toEqual({ transactions: 0, deliveries: 0 });
    } finally {
      await receiver.close();
    }
  });
});
