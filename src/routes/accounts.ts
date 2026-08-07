import { Router, type RequestHandler } from "express";
import type { Pool } from "pg";
import { z } from "zod";

const accountSchema = z
  .object({
    gateway: z.string().trim().min(1).max(50),
    accountNumber: z.string().trim().min(1).max(50),
    accountName: z.string().trim().min(1).max(150),
    balance: z.number().int().safe().min(0).default(0),
    active: z.boolean().default(true),
  })
  .strict();

function serialize(row: Record<string, unknown>) {
  return {
    id: row.id,
    gateway: row.gateway,
    accountNumber: row.account_number,
    accountName: row.account_name,
    balance: row.balance,
    active: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function accountRouter(database: Pool): Router {
  const router = Router();

  const create: RequestHandler = async (request, response) => {
    const body = accountSchema.parse(request.body);
    const result = await database.query(
      `INSERT INTO sandbox_accounts
        (gateway, account_number, account_name, balance, is_active)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [
        body.gateway,
        body.accountNumber,
        body.accountName,
        body.balance,
        body.active,
      ],
    );
    response.status(201).json({ account: serialize(result.rows[0]) });
  };

  const list: RequestHandler = async (_request, response) => {
    const result = await database.query(
      "SELECT * FROM sandbox_accounts ORDER BY id",
    );
    response.json({ accounts: result.rows.map(serialize) });
  };

  router.post("/", create);
  router.get("/", list);
  return router;
}
