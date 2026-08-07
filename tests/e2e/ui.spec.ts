import { execFileSync } from "node:child_process";
import pg from "pg";
import { expect, test } from "@playwright/test";
import { prepareDatabase } from "../integration/setup.js";
import { env } from "../../src/config/env.js";

const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
const composeArgs = ["compose", "-f", "compose.yaml", "-f", "compose.e2e.yaml"];

async function seedAccount() {
  await pool.query(
    `INSERT INTO sandbox_accounts (gateway, account_number, account_name, balance)
     VALUES ('Vietcombank', '1017588888', 'E2E ACCOUNT', 100000000)`,
  );
}

async function createWebhookThroughUi(
  page: import("@playwright/test").Page,
  mode: "ok" | "fail",
) {
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Add webhook" }).click();
  await page.getByLabel("Name *", { exact: true }).fill(`E2E ${mode}`);
  await page
    .getByLabel("HTTP(S) URL *")
    .fill(`http://127.0.0.1:3000/dev/receiver/${mode}`);
  await page.getByLabel("API key *", { exact: true }).fill("e2e-secret");
  await page.getByRole("button", { name: "Save webhook" }).click();
  await expect(page.getByText(`E2E ${mode}`, { exact: true })).toBeVisible();
}

async function simulate(
  page: import("@playwright/test").Page,
  content: string,
) {
  await page.getByRole("link", { name: "Simulator" }).click();
  await page.getByLabel("Content *").fill(content);
  await page.getByRole("button", { name: "Simulate transfer" }).click();
  await expect(page.locator("#result-json")).toBeVisible();
  return JSON.parse((await page.locator("#result-json").textContent()) ?? "{}");
}

test.beforeEach(async () => {
  await prepareDatabase(pool);
  await seedAccount();
});

test.afterAll(async () => pool.end());

test("responsive workbench has no overflow or wrapped affordance text", async ({
  page,
}) => {
  for (const width of [320, 375, 414, 768]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const audit = await page.evaluate(() => {
      const candidates = [...document.querySelectorAll("button, a")].filter(
        (element) => element.getClientRects().length > 0,
      );
      const wrapped = candidates.filter((element) => {
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        let node = walker.nextNode();
        while (node) {
          if (node.textContent?.trim()) {
            const range = document.createRange();
            range.selectNodeContents(node);
            const lines = new Set(
              [...range.getClientRects()].map((rect) => Math.round(rect.top)),
            );
            if (lines.size > 1) return true;
          }
          node = walker.nextNode();
        }
        return false;
      });
      return {
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        wrapped: wrapped.map((element) => element.textContent?.trim()),
      };
    });
    expect(audit, `viewport ${width}px`).toEqual({
      overflow: false,
      wrapped: [],
    });
  }
});

test("@smoke happy path reaches delivered with an immutable payload", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "What does the client receive?" }),
  ).toBeVisible();
  await expect(page.getByText("Apikey <configured secret>")).toBeVisible();
  await expect(
    page.getByText("The QR only pre-fills bank transfer data", {
      exact: false,
    }),
  ).toBeVisible();
  await createWebhookThroughUi(page, "ok");
  const payload = await simulate(page, "dh123456 browser happy path");
  expect(payload.code).toBe("DH123456");

  await page.getByRole("link", { name: "Deliveries" }).click();
  const row = page.locator("[data-delivery-id]").first();
  await expect(row.locator(".status--delivered")).toBeVisible({
    timeout: 10_000,
  });
  await row.click();
  await expect(page.getByRole("heading", { name: /Delivery #/ })).toBeVisible();
  await expect(page.locator("#delivery-detail pre")).toContainText(
    payload.referenceCode,
  );
  await expect(page.getByText("Attempt 1", { exact: true })).toBeVisible();
});

test("delivery history can be filtered by receiving account", async ({
  page,
}) => {
  await page.goto("/");
  await createWebhookThroughUi(page, "ok");
  await simulate(page, "DH111111 first account history");

  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Add account" }).click();
  await page.getByLabel("Gateway / bank *").fill("ACB");
  await page.getByLabel("Account number *").fill("222233334444");
  await page.getByLabel("Account name *").fill("SECOND E2E ACCOUNT");
  await page.getByRole("button", { name: "Create account" }).click();

  await page.getByRole("link", { name: "Simulator" }).click();
  const secondAccountId = await page
    .locator("#account-id option")
    .filter({ hasText: "ACB · 222233334444" })
    .getAttribute("value");
  await page.locator("#account-id").selectOption(secondAccountId!);
  await page.getByLabel("Content *").fill("DH222222 second account history");
  await page.getByRole("button", { name: "Simulate transfer" }).click();

  await page.getByRole("link", { name: "Deliveries" }).click();
  await page
    .locator("#delivery-account-filter")
    .selectOption({ label: "Vietcombank · 1017588888" });
  await expect(
    page.locator("[data-delivery-id]"),
    "first account history",
  ).toHaveCount(1);
  await expect(page.locator("[data-delivery-id]")).toContainText(
    "Vietcombank · 1017588888",
  );

  await page
    .locator("#delivery-account-filter")
    .selectOption({ label: "ACB · 222233334444" });
  await expect(
    page.locator("[data-delivery-id]"),
    "second account history",
  ).toHaveCount(1);
  await expect(page.locator("[data-delivery-id]")).toContainText(
    "ACB · 222233334444",
  );
});

test("code is null when content has no configured payment code", async ({
  page,
}) => {
  await page.goto("/");
  const payload = await simulate(page, "payment without invoice token");
  expect(payload.code).toBeNull();
  await expect(page.locator("#code-preview")).toHaveText("null");
});

test("failed delivery can be edited, replayed, and delivered with the same id", async ({
  page,
}) => {
  await page.goto("/");
  await createWebhookThroughUi(page, "fail");
  const payload = await simulate(page, "DH654321 replay browser path");
  await page.getByRole("link", { name: "Deliveries" }).click();
  const row = page.locator("[data-delivery-id]").first();
  await expect(row.locator(".status--failed")).toBeVisible({
    timeout: 10_000,
  });

  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  await page
    .getByLabel("HTTP(S) URL *")
    .fill("http://127.0.0.1:3000/dev/receiver/ok");
  await page.getByRole("button", { name: "Save webhook" }).click();
  await page.getByRole("link", { name: "Deliveries" }).click();
  await row.click();
  await expect(page.locator("#delivery-detail pre")).toContainText(
    `"id": ${payload.id}`,
  );
  await page.getByRole("button", { name: "Replay" }).click();
  await expect(row.locator(".status--delivered")).toBeVisible({
    timeout: 10_000,
  });
  await row.click();
  await expect(page.locator("#delivery-detail pre")).toContainText(
    `"id": ${payload.id}`,
  );
  await expect(page.getByText("Attempt 5", { exact: true })).toBeVisible();
});

test("restart recovers a stale processing lease and completes it", async ({
  page,
}) => {
  execFileSync("docker", [...composeArgs, "stop", "api"], { stdio: "inherit" });
  try {
    await prepareDatabase(pool);
    const account = await pool.query<{ id: number }>(
      `INSERT INTO sandbox_accounts (gateway, account_number, account_name, balance)
       VALUES ('Vietcombank', '2026080601', 'RECOVERY ACCOUNT', 100) RETURNING id`,
    );
    const webhook = await pool.query<{ id: number }>(
      `INSERT INTO webhooks (name, url, api_key)
       VALUES ('Recovery receiver', 'http://127.0.0.1:3000/dev/receiver/ok', 'recovery-secret') RETURNING id`,
    );
    const transaction = await pool.query<{ id: number }>(
      `INSERT INTO transactions
        (account_id, transaction_date, code, content, description, transfer_amount, accumulated, reference_code)
       VALUES ($1, NOW(), 'DH777777', 'DH777777 restart recovery', 'stale lease', 100, 200, 'FT260806RECOVERY')
       RETURNING id`,
      [account.rows[0]!.id],
    );
    const payload = {
      id: transaction.rows[0]!.id,
      gateway: "Vietcombank",
      transactionDate: "2026-08-06 11:08:33",
      accountNumber: "2026080601",
      subAccount: "",
      code: "DH777777",
      content: "DH777777 restart recovery",
      transferType: "in",
      description: "stale lease",
      transferAmount: 100,
      accumulated: 200,
      referenceCode: "FT260806RECOVERY",
    };
    const delivery = await pool.query<{ id: number }>(
      `INSERT INTO webhook_deliveries
        (transaction_id, webhook_id, status, payload, processing_started_at, attempt_count, cycle_attempt_count)
       VALUES ($1, $2, 'processing', $3::jsonb, NOW() - INTERVAL '5 minutes', 1, 1)
       RETURNING id`,
      [transaction.rows[0]!.id, webhook.rows[0]!.id, JSON.stringify(payload)],
    );
    await pool.query(
      `INSERT INTO webhook_attempts (delivery_id, attempt_number, request_payload)
       VALUES ($1, 1, $2::jsonb)`,
      [delivery.rows[0]!.id, JSON.stringify(payload)],
    );
  } finally {
    execFileSync("docker", [...composeArgs, "start", "api"], {
      stdio: "inherit",
    });
  }

  await expect
    .poll(
      async () =>
        fetch("http://127.0.0.1:3000/ready")
          .then((response) => response.ok)
          .catch(() => false),
      { timeout: 15_000 },
    )
    .toBe(true);
  await page.goto("/");
  await page.getByRole("link", { name: "Deliveries" }).click();
  const row = page.locator("[data-delivery-id]").first();
  await expect(row.locator(".status--delivered")).toBeVisible({
    timeout: 15_000,
  });
  await row.click();
  await expect(
    page.getByText("Worker lease expired", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Attempt 2", { exact: true })).toBeVisible();
});

test("language switches instantly, preserves form state, and persists after reload", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(
    page.getByRole("heading", { name: "Create an incoming transfer" }),
  ).toBeVisible();

  await page.getByLabel("Content *").fill("DH123456 dữ liệu đang nhập");
  await page.getByRole("button", { name: "VI", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "vi");
  await expect(
    page.getByRole("heading", { name: "Tạo giao dịch tiền vào" }),
  ).toBeVisible();
  await expect(page.getByLabel("Nội dung chuyển khoản *")).toHaveValue(
    "DH123456 dữ liệu đang nhập",
  );
  await expect(
    page.getByRole("button", { name: "VI", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(
    await page.evaluate(() => localStorage.getItem("sepay-sandbox-locale")),
  ).toBe("vi");

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "vi");
  await expect(
    page.getByRole("heading", { name: "Tạo giao dịch tiền vào" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Create an incoming transfer" }),
  ).toBeVisible();
});

test("unsupported browser locale falls back to Vietnamese", async ({
  browser,
}) => {
  const context = await browser.newContext({ locale: "fr-FR" });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "vi");
  await expect(page.getByRole("link", { name: "Mô phỏng" })).toBeVisible();
  await context.close();
});

test("Vietnamese workbench remains responsive on desktop and mobile", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "VI", exact: true }).click();
  for (const width of [320, 375, 414, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(
      page.getByRole("heading", { name: "Tạo giao dịch tiền vào" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "VI", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      `viewport ${width}px`,
    ).toBe(true);
  }
  await expect(page.locator("#account-id option").first()).toContainText("₫");
});

test("VietQR updates safely, supports templates, copy, download, and error state", async ({
  page,
  context,
}) => {
  const qrRequest = /^https:\/\/vietqr\.app\/img\?/;
  const pixel = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64",
  );
  await page.route(qrRequest, (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: pixel }),
  );
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await expect(page.locator("#qr-preview")).toHaveAttribute(
    "data-state",
    "ready",
  );

  await page.getByLabel("Amount *").fill("750000");
  await page.getByLabel("Content *").fill("Đơn hàng #1 & trà sữa");
  await page.getByLabel("QR template").selectOption("qronly");
  await page.getByLabel("Show information").check();
  await expect
    .poll(async () =>
      new URL(
        (await page.locator("#qr-image").getAttribute("src"))!,
      ).searchParams.get("des"),
    )
    .toBe("Don hang #1 & tra sua");

  const imageUrl = new URL(
    (await page.locator("#qr-image").getAttribute("src"))!,
  );
  expect(Object.fromEntries(imageUrl.searchParams)).toMatchObject({
    acc: "1017588888",
    bank: "Vietcombank",
    amount: "750000",
    des: "Don hang #1 & tra sua",
    template: "qronly",
    showinfo: "true",
  });
  await page.getByRole("button", { name: "Copy URL" }).click();
  await expect(
    page.getByRole("button", { name: "QR URL copied." }),
  ).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    imageUrl.toString(),
  );

  const downloadUrl = new URL(
    (await page
      .getByRole("link", { name: "Download image" })
      .getAttribute("href"))!,
  );
  expect(downloadUrl.searchParams.get("download")).toBe("true");
  expect(downloadUrl.searchParams.get("template")).toBe("qronly");

  await page.unroute(qrRequest);
  await page.route(qrRequest, (route) => route.abort("failed"));
  await page.getByLabel("Content *").fill("DH999999 force image error");
  await expect(page.locator("#qr-preview")).toHaveAttribute(
    "data-state",
    "error",
  );
  await expect(
    page.getByText("The QR image could not load.", { exact: false }),
  ).toBeVisible();
});
