import { Router, type RequestHandler } from "express";
import type { Pool } from "pg";
import { z } from "zod";
import {
  getTransaction,
  listTransactions,
  simulateTransaction,
} from "../services/transaction-service.js";

const simulateSchema = z
  .object({
    accountId: z.number().int().positive().safe(),
    transferAmount: z.number().int().positive().safe(),
    content: z.string().min(1).max(2000),
    description: z.string().max(2000).default(""),
  })
  .strict();

const idSchema = z.coerce.number().int().positive().safe();

export function transactionRouter(database: Pool): Router {
  const router = Router();

  const simulate: RequestHandler = async (request, response) => {
    const body = simulateSchema.parse(request.body);
    response.status(201).json(await simulateTransaction(database, body));
  };

  const list: RequestHandler = async (_request, response) => {
    response.json({ transactions: await listTransactions(database) });
  };

  const get: RequestHandler = async (request, response) => {
    response.json({
      transaction: await getTransaction(
        database,
        idSchema.parse(request.params.id),
      ),
    });
  };

  router.post("/simulate", simulate);
  router.get("/", list);
  router.get("/:id", get);
  return router;
}
