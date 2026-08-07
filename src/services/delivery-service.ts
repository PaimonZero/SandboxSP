import type { Pool } from "pg";
import { AppError } from "../middleware/error-handler.js";

export const DELIVERY_STATUSES = [
  "pending",
  "processing",
  "retrying",
  "delivered",
  "failed",
] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

interface DeliveryRow {
  id: number;
  transaction_id: number;
  account_id: number;
  account_number: string;
  gateway: string;
  webhook_id: number;
  webhook_name: string;
  webhook_url: string;
  status: DeliveryStatus;
  payload: unknown;
  attempt_count: number;
  cycle_attempt_count: number;
  next_attempt_at: Date;
  processing_started_at: Date | null;
  delivered_at: Date | null;
  last_error: string | null;
  created_at: Date;
  updated_at: Date;
}

function serializeDelivery(row: DeliveryRow) {
  return {
    id: row.id,
    transactionId: row.transaction_id,
    accountId: row.account_id,
    accountNumber: row.account_number,
    gateway: row.gateway,
    webhookId: row.webhook_id,
    webhookName: row.webhook_name,
    webhookUrl: row.webhook_url,
    status: row.status,
    payload: row.payload,
    attemptCount: row.attempt_count,
    cycleAttemptCount: row.cycle_attempt_count,
    nextAttemptAt: row.next_attempt_at,
    processingStartedAt: row.processing_started_at,
    deliveredAt: row.delivered_at,
    lastError: row.last_error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const DELIVERY_SELECT = `
  SELECT d.*, w.name AS webhook_name, w.url AS webhook_url,
         t.account_id, a.account_number, a.gateway
  FROM webhook_deliveries d
  JOIN webhooks w ON w.id = d.webhook_id
  JOIN transactions t ON t.id = d.transaction_id
  JOIN sandbox_accounts a ON a.id = t.account_id
`;

/** Returns delivery metadata and immutable payload snapshots without webhook secrets. */
export async function listDeliveries(
  database: Pool,
  filters: {
    status?: DeliveryStatus;
    accountId?: number;
    limit: number;
    offset: number;
  },
) {
  const values: unknown[] = [];
  const conditions: string[] = [];
  if (filters.status) {
    values.push(filters.status);
    conditions.push(`d.status = $${values.length}`);
  }
  if (filters.accountId) {
    values.push(filters.accountId);
    conditions.push(`t.account_id = $${values.length}`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  values.push(filters.limit, filters.offset);
  const limitPosition = values.length - 1;
  const result = await database.query<DeliveryRow>(
    `${DELIVERY_SELECT} ${where} ORDER BY d.id DESC
     LIMIT $${limitPosition} OFFSET $${limitPosition + 1}`,
    values,
  );
  return result.rows.map(serializeDelivery);
}

export async function getDelivery(database: Pool, id: number) {
  const result = await database.query<DeliveryRow>(
    `${DELIVERY_SELECT} WHERE d.id = $1`,
    [id],
  );
  const delivery = result.rows[0];
  if (!delivery)
    throw new AppError(404, "DELIVERY_NOT_FOUND", "Delivery not found");
  return serializeDelivery(delivery);
}

export async function listDeliveryAttempts(database: Pool, deliveryId: number) {
  await getDelivery(database, deliveryId);
  const result = await database.query(
    `SELECT id, delivery_id, attempt_number, request_payload, response_status,
            response_body, error_message, started_at, finished_at
     FROM webhook_attempts WHERE delivery_id = $1 ORDER BY attempt_number`,
    [deliveryId],
  );
  return result.rows.map((row) => ({
    id: row.id,
    deliveryId: row.delivery_id,
    attemptNumber: row.attempt_number,
    requestPayload: row.request_payload,
    responseStatus: row.response_status,
    responseBody: row.response_body,
    errorMessage: row.error_message,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
  }));
}

/** Requeues the existing delivery while preserving its transaction, payload, and attempt history. */
export async function replayDelivery(database: Pool, id: number) {
  const result = await database.query<{ id: number }>(
    `UPDATE webhook_deliveries
     SET status = 'pending', next_attempt_at = NOW(), last_error = NULL,
         cycle_attempt_count = 0, processing_started_at = NULL,
         delivered_at = NULL, updated_at = NOW()
     WHERE id = $1 AND status IN ('delivered', 'failed')
     RETURNING id`,
    [id],
  );
  if (result.rows[0]) return getDelivery(database, id);

  const current = await database.query<{ status: DeliveryStatus }>(
    "SELECT status FROM webhook_deliveries WHERE id = $1",
    [id],
  );
  if (!current.rows[0])
    throw new AppError(404, "DELIVERY_NOT_FOUND", "Delivery not found");
  throw new AppError(
    409,
    "DELIVERY_NOT_REPLAYABLE",
    "Only delivered or failed deliveries can be replayed",
  );
}
