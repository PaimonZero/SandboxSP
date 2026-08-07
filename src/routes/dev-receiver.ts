import { Router } from "express";

export interface ReceivedWebhook {
  payload: unknown;
  authorization: string | undefined;
  userAgent: string | undefined;
}

const receivedWebhooks: ReceivedWebhook[] = [];

export function getReceivedWebhooks(): readonly ReceivedWebhook[] {
  return receivedWebhooks;
}

export function clearReceivedWebhooks(): void {
  receivedWebhooks.length = 0;
}

/** Development-only receiver records auth in memory for assertions but never logs it. */
export function devReceiverRouter(): Router {
  const router = Router();
  router.post("/:mode", async (request, response) => {
    receivedWebhooks.push({
      payload: request.body,
      authorization: request.header("authorization"),
      userAgent: request.header("user-agent"),
    });

    if (request.params.mode === "timeout") {
      await new Promise((resolve) => setTimeout(resolve, 6_000));
    }
    if (request.params.mode === "fail") {
      response.status(500).send("Development receiver failure");
      return;
    }
    response.status(200).json({ received: true });
  });
  return router;
}
