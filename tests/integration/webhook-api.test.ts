import pg from "pg";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { env } from "../../src/config/env.js";
import { simulateTransaction } from "../../src/services/transaction-service.js";
import { insertAccount, insertWebhook, prepareDatabase } from "./setup.js";

const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
const app = createApp(pool);

describe("webhook API redaction", () => {
  beforeEach(async () => prepareDatabase(pool));
  afterAll(async () => pool.end());

  it("never returns the API key on create, list or patch", async () => {
    const secret = "do-not-expose-this-key";
    const created = await request(app).post("/api/webhooks").send({
      name: "Receiver",
      url: "http://receiver.test/hook",
      apiKey: secret,
    });
    expect(created.status).toBe(201);
    expect(JSON.stringify(created.body)).not.toContain(secret);
    expect(created.body.webhook).not.toHaveProperty("apiKey");

    const listed = await request(app).get("/api/webhooks");
    expect(listed.status).toBe(200);
    expect(JSON.stringify(listed.body)).not.toContain(secret);

    const patched = await request(app)
      .patch(`/api/webhooks/${created.body.webhook.id}`)
      .send({ apiKey: "replacement-secret", active: false });
    expect(patched.status).toBe(200);
    expect(JSON.stringify(patched.body)).not.toContain("replacement-secret");
    expect(patched.body.webhook.active).toBe(false);
  });

  it("filters delivery history by account and exposes safe account metadata", async () => {
    const firstAccountId = await insertAccount(pool);
    const secondAccount = await pool.query<{ id: number }>(
      `INSERT INTO sandbox_accounts (gateway, account_number, account_name, balance)
       VALUES ('ACB', '222233334444', 'SECOND ACCOUNT', 0) RETURNING id`,
    );
    await insertWebhook(pool);
    await simulateTransaction(pool, {
      accountId: firstAccountId,
      transferAmount: 100,
      content: "DH111111 first account",
      description: "",
    });
    await simulateTransaction(pool, {
      accountId: secondAccount.rows[0]!.id,
      transferAmount: 200,
      content: "DH222222 second account",
      description: "",
    });

    const response = await request(app).get(
      `/api/deliveries?accountId=${firstAccountId}&limit=20&offset=0`,
    );
    expect(response.status).toBe(200);
    expect(response.body.deliveries).toHaveLength(1);
    expect(response.body.deliveries[0]).toMatchObject({
      accountId: firstAccountId,
      accountNumber: "1017588888",
      gateway: "Vietcombank",
      payload: { code: "DH111111" },
    });
  });
});
