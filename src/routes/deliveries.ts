import { Router, type RequestHandler } from "express";
import type { Pool } from "pg";
import { z } from "zod";
import {
  DELIVERY_STATUSES,
  getDelivery,
  listDeliveries,
  listDeliveryAttempts,
  replayDelivery,
} from "../services/delivery-service.js";

const idSchema = z.coerce.number().int().positive().safe();
const querySchema = z.object({
  status: z.enum(DELIVERY_STATUSES).optional(),
  accountId: z.coerce.number().int().positive().safe().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export function deliveryRouter(database: Pool): Router {
  const router = Router();

  const list: RequestHandler = async (request, response) => {
    const query = querySchema.parse(request.query);
    response.json({ deliveries: await listDeliveries(database, query) });
  };

  const detail: RequestHandler = async (request, response) => {
    response.json({
      delivery: await getDelivery(database, idSchema.parse(request.params.id)),
    });
  };

  const attempts: RequestHandler = async (request, response) => {
    const id = idSchema.parse(request.params.id);
    response.json({ attempts: await listDeliveryAttempts(database, id) });
  };

  const replay: RequestHandler = async (request, response) => {
    const id = idSchema.parse(request.params.id);
    response.json({ delivery: await replayDelivery(database, id) });
  };

  router.get("/", list);
  router.get("/:id/attempts", attempts);
  router.post("/:id/replay", replay);
  router.get("/:id", detail);
  return router;
}
