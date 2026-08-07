import express, { type RequestHandler } from "express";
import { resolve } from "node:path";
import type { Pool } from "pg";
import { pool as defaultPool } from "./config/database.js";
import { env } from "./config/env.js";
import { deliveryRouter } from "./routes/deliveries.js";
import { publicConfigRouter } from "./routes/public-config.js";
import { devReceiverRouter } from "./routes/dev-receiver.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { accountRouter } from "./routes/accounts.js";
import { transactionRouter } from "./routes/transactions.js";
import { webhookRouter } from "./routes/webhooks.js";

export function createApp(database: Pool = defaultPool) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "100kb" }));

  app.get("/health", (_request, response) => {
    response.json({ status: "ok" });
  });

  const ready: RequestHandler = async (_request, response) => {
    await database.query("SELECT 1");
    response.json({ status: "ready" });
  };
  app.get("/ready", ready);

  app.use("/api/config", publicConfigRouter());
  app.use("/api/accounts", accountRouter(database));
  app.use("/api/webhooks", webhookRouter(database));
  app.use("/api/transactions", transactionRouter(database));
  app.use("/api/deliveries", deliveryRouter(database));
  if (env.DEV_RECEIVER_ENABLED) app.use("/dev/receiver", devReceiverRouter());

  app.get("/tokens.css", (_request, response) =>
    response.sendFile(resolve("tokens.css")),
  );
  app.use(express.static(resolve("public")));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
