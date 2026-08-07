import { Router } from "express";
import { env } from "../config/env.js";
import { DELIVERY_STATUSES } from "../services/delivery-service.js";

/** Exposes only non-secret behavior settings required for an accurate simulator preview. */
export function publicConfigRouter(): Router {
  const router = Router();
  router.get("/", (_request, response) => {
    response.json({
      config: {
        paymentCodeRegex: env.PAYMENT_CODE_REGEX,
        transactionTimezone: env.TRANSACTION_TIMEZONE,
        retryDelaysSeconds: env.WEBHOOK_RETRY_DELAYS_SECONDS,
        workerPollIntervalMs: env.WORKER_POLL_INTERVAL_MS,
        privateWebhookTargetsAllowed: env.ALLOW_PRIVATE_WEBHOOK_TARGETS,
        deliveryStatuses: DELIVERY_STATUSES,
      },
    });
  });
  return router;
}
