import { Router, type RequestHandler } from "express";
import type { Pool } from "pg";
import { z } from "zod";
import { AppError } from "../middleware/error-handler.js";
import { env } from "../config/env.js";
import { mapTransactionPayload } from "../services/payload-mapper.js";
import { sendWebhook } from "../services/webhook-sender.js";
import { assertWebhookTargetAllowed } from "../services/webhook-target.js";

const webhookUrlSchema = z
  .string()
  .url()
  .refine(
    (value) => ["http:", "https:"].includes(new URL(value).protocol),
    "Webhook URL must use HTTP or HTTPS",
  );

const createSchema = z
  .object({
    name: z.string().trim().min(1).max(150),
    url: webhookUrlSchema,
    apiKey: z.string().min(1).max(500),
    active: z.boolean().default(true),
  })
  .strict();

const patchSchema = createSchema
  .partial()
  .refine((body) => Object.keys(body).length > 0, {
    message: "At least one field is required",
  });

const idSchema = z.coerce.number().int().positive();

function serialize(row: Record<string, unknown>) {
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    active: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function webhookRouter(database: Pool): Router {
  const router = Router();

  const create: RequestHandler = async (request, response) => {
    const body = createSchema.parse(request.body);
    assertWebhookTargetAllowed(body.url, env.ALLOW_PRIVATE_WEBHOOK_TARGETS);
    const result = await database.query(
      `INSERT INTO webhooks (name, url, api_key, is_active)
       VALUES ($1, $2, $3, $4) RETURNING id, name, url, is_active, created_at, updated_at`,
      [body.name, body.url, body.apiKey, body.active],
    );
    response.status(201).json({ webhook: serialize(result.rows[0]) });
  };

  const list: RequestHandler = async (_request, response) => {
    const result = await database.query(
      "SELECT id, name, url, is_active, created_at, updated_at FROM webhooks ORDER BY id",
    );
    response.json({ webhooks: result.rows.map(serialize) });
  };

  const patch: RequestHandler = async (request, response) => {
    const id = idSchema.parse(request.params.id);
    const body = patchSchema.parse(request.body);
    if (body.url)
      assertWebhookTargetAllowed(body.url, env.ALLOW_PRIVATE_WEBHOOK_TARGETS);
    const current = await database.query(
      "SELECT * FROM webhooks WHERE id = $1",
      [id],
    );
    if (!current.rows[0])
      throw new AppError(404, "WEBHOOK_NOT_FOUND", "Webhook not found");

    const row = current.rows[0];
    const result = await database.query(
      `UPDATE webhooks SET name = $1, url = $2, api_key = $3, is_active = $4, updated_at = NOW()
       WHERE id = $5 RETURNING id, name, url, is_active, created_at, updated_at`,
      [
        body.name ?? row.name,
        body.url ?? row.url,
        body.apiKey ?? row.api_key,
        body.active ?? row.is_active,
        id,
      ],
    );
    response.json({ webhook: serialize(result.rows[0]) });
  };

  const testWebhook: RequestHandler = async (request, response) => {
    const id = idSchema.parse(request.params.id);
    const result = await database.query(
      "SELECT url, api_key FROM webhooks WHERE id = $1",
      [id],
    );
    const webhook = result.rows[0];
    if (!webhook)
      throw new AppError(404, "WEBHOOK_NOT_FOUND", "Webhook not found");

    const now = new Date();
    const payload = mapTransactionPayload({
      id: 0,
      gateway: "TEST",
      transactionDate: now,
      accountNumber: "TEST",
      subAccount: "",
      code: null,
      content: "[SEPAY SANDBOX TEST] webhook connectivity check",
      transferType: "in",
      description: "This payload does not represent a transaction",
      transferAmount: 1,
      accumulated: 0,
      referenceCode: `TEST${now.getTime()}`,
    });
    const testResult = await sendWebhook({
      url: webhook.url,
      apiKey: webhook.api_key,
      payload,
      timeoutMs: env.WEBHOOK_TIMEOUT_MS,
      maxResponseBytes: env.WEBHOOK_MAX_RESPONSE_BYTES,
    });
    response.status(testResult.success ? 200 : 502).json({ test: testResult });
  };

  router.post("/", create);
  router.get("/", list);
  router.patch("/:id", patch);
  router.post("/:id/test", testWebhook);
  return router;
}
