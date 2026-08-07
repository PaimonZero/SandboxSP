# SePay Mock Sandbox

Local development sandbox for simulating incoming bank transfers and delivering immutable, SePay-compatible webhook payloads. It does not connect to a bank and must never be used as proof of payment.

Part 3 includes the browser workbench, account/webhook management, a polling delivery log, delivery detail and replay, configurable payload/runtime behavior, and browser E2E coverage. Parts 1–2 API and worker contracts remain unchanged.

## Run the complete sandbox

```bash
docker compose up --build
```

Open the UI at [http://localhost:3000](http://localhost:3000). The API health endpoints are:

```bash
curl http://localhost:3000/health
curl http://localhost:3000/ready
```

Migration and seed run automatically when the API container starts. The default account is Vietcombank `1017588888` with balance `100000000` VND.

To reset to an empty database volume and rerun migration/seed:

```bash
docker compose down -v
docker compose up --build
```

`down -v` permanently deletes the sandbox PostgreSQL volume.

## UI workflow

The Workbench has three views:

- **Simulator** selects an account, previews the configured payment-code regex, creates the incoming transfer, and displays the immutable payload plus queued delivery count. Its VietQR panel builds a safely encoded `https://vietqr.app/img?` URL in the browser, updates from account/amount/content changes, previews the remote image, and supports `compact`, `qronly`, `standee`, copy, and `download=true`. The API never proxies the image.
- **Deliveries** polls every 2.5 seconds, filters by account and status, and displays `pending`, `processing`, `retrying`, `delivered`, or `failed`. Each row identifies the receiving bank account. Open it to inspect the exact payload, receiver attempt history, response, or error; copy JSON; or replay a terminal delivery.
- **Settings** creates accounts and creates, edits, activates, tests, or deactivates webhooks. API keys are write-only and never rendered back into the page.

Use `Ctrl+K` or `Cmd+K` to open the keyboard command palette. Switch **VI / EN** in the header without reloading; the preference is stored in `localStorage`. Browser English selects English, while Vietnamese and unsupported browser locales fall back to Vietnamese. Currency uses `vi-VN` or `en-US`, and UI timestamps always use `Asia/Ho_Chi_Minh`.

## Environment

Copy `.env.example` to `.env` for local Node development.

| Variable                        |              Default | Purpose                                                            |
| ------------------------------- | -------------------: | ------------------------------------------------------------------ |
| `PORT`                          |               `3000` | HTTP port                                                          |
| `DATABASE_URL`                  | local PostgreSQL URL | PostgreSQL connection                                              |
| `DB_POOL_MAX`                   |                 `10` | Maximum database pool size                                         |
| `WORKER_ENABLED`                |               `true` | Enables polling in the API process                                 |
| `WORKER_POLL_INTERVAL_MS`       |               `1000` | Worker polling interval                                            |
| `WORKER_BATCH_SIZE`             |                 `10` | Maximum delivery claims per poll                                   |
| `WEBHOOK_TIMEOUT_MS`            |               `5000` | Receiver request timeout                                           |
| `WEBHOOK_MAX_RESPONSE_BYTES`    |               `4096` | Maximum stored receiver response body                              |
| `WEBHOOK_RETRY_DELAYS_SECONDS`  |            `5,15,30` | Comma-separated retry delays; total attempts are delays + 1        |
| `PROCESSING_STALE_AFTER_MS`     |              `60000` | Processing lease age before startup recovery                       |
| `PAYMENT_CODE_REGEX`            |   `\bDH[0-9]{6,8}\b` | Case-insensitive code extraction pattern                           |
| `TRANSACTION_TIMEZONE`          |   `Asia/Ho_Chi_Minh` | IANA timezone used for payload wall-clock timestamps               |
| `ALLOW_PRIVATE_WEBHOOK_TARGETS` |               `true` | Development-only switch allowing localhost/private literal targets |
| `DEV_RECEIVER_ENABLED`          |              `false` | Enables the sample receiver endpoints                              |

The application validates all settings at startup. Set `ALLOW_PRIVATE_WEBHOOK_TARGETS=false` for any environment exposed beyond a trusted development machine. The current control blocks localhost and private literal IPs; full DNS resolution/rebinding protection remains backlog work.

## API and cURL walkthrough

### Create or list accounts

```bash
curl -X POST http://localhost:3000/api/accounts \
  -H 'Content-Type: application/json' \
  -d '{"gateway":"Vietcombank","accountNumber":"1234567890","accountName":"SANDBOX DEMO","balance":0}'

curl http://localhost:3000/api/accounts
```

### Create and test a webhook

For a receiver running directly on your host at port `8080`, use `host.docker.internal` because the worker executes inside the API container:

```bash
curl -X POST http://localhost:3000/api/webhooks \
  -H 'Content-Type: application/json' \
  -d '{"name":"Local receiver","url":"http://host.docker.internal:8080/webhook","apiKey":"local-secret","active":true}'

curl -X POST http://localhost:3000/api/webhooks/1/test
curl http://localhost:3000/api/webhooks
```

Compose includes the Linux `host-gateway` mapping. On Docker Desktop, the same hostname is built in. A receiver in another Compose service should use its service name instead. Do not put API keys in webhook URLs.

### Simulate a transaction

```bash
curl -X POST http://localhost:3000/api/transactions/simulate \
  -H 'Content-Type: application/json' \
  -d '{"accountId":1,"transferAmount":500000,"content":"DH123456 thanh toan hoa don","description":"NGUYEN VAN A chuyen tien"}'
```

The client supplies `content`, never `code`. The server extracts the first configured regex match, normalizes it to uppercase, or emits `code: null`; a missing code does not invalidate the transfer. Amounts and balances are safe integers. Account locking, balance update, transaction insert, and delivery snapshots commit atomically.

The QR image and webhook are separate concerns. VietQR only pre-fills bank transfer fields for a banking app. Scanning it does not call this sandbox. For a local demo, enter the same amount/content shown in the QR panel and click **Simulate transfer**; this creates the transaction and queues its immutable JSON body for every active webhook.

The client receives that JSON as the raw request body with `Content-Type: application/json`, `Authorization: Apikey <configured secret>`, and `User-Agent: SePay-Mock-Sandbox/1.0`. It should return any HTTP 2xx status; response JSON is not required.

### Inspect and replay deliveries

```bash
curl 'http://localhost:3000/api/deliveries?status=failed&limit=20&offset=0'
curl 'http://localhost:3000/api/deliveries?accountId=1&limit=20&offset=0'
curl http://localhost:3000/api/deliveries/1
curl http://localhost:3000/api/deliveries/1/attempts
curl -X POST http://localhost:3000/api/deliveries/1/replay
```

Replay is valid only for `delivered` or `failed`. It preserves the transaction, delivery, payload snapshot, previous attempts, `id`, `transactionDate`, and `referenceCode`, then continues attempt numbering. `id` is the receiver's idempotency key; `referenceCode` is a reconciliation identifier and must not be used to find an invoice.

## Webhook behavior and security

The sender posts the snapshot with:

```http
Content-Type: application/json
Authorization: Apikey <secret>
User-Agent: SePay-Mock-Sandbox/1.0
```

Only HTTP 200–299 succeeds. Redirects are not followed. Timeout, stored response limit, retry delays, and stale-lease recovery are configurable. Multiple workers claim deliveries atomically, and restart recovery closes unfinished attempts before retrying the same snapshot.

API keys are absent from API responses, attempt records, and application logs. They are stored as plain text for this trusted local MVP. Production hardening is listed below.

## Development receiver

With `DEV_RECEIVER_ENABLED=true`:

- `POST /dev/receiver/ok` returns 200.
- `POST /dev/receiver/fail` returns 500.
- `POST /dev/receiver/timeout` delays for six seconds.

The receiver is for tests only. It stores requests in process memory and never logs authorization data.

## Local development and checks

Node.js 22 and PostgreSQL are recommended.

```bash
npm ci
npm run migrate
npm run seed
npm run dev
```

Run static checks and unit/integration tests with the Compose API stopped so its worker cannot consume test fixtures:

```bash
docker compose stop api
npm run format:check
npm run lint
npm run build
npm test
```

Run browser E2E against the deterministic Compose override:

```bash
docker compose -f compose.yaml -f compose.e2e.yaml up -d --build --wait
npx playwright install chromium
npm run test:e2e
```

The E2E suite covers the delivered happy path, `code = null`, HTTP 500 to failed then replay with payload identity, and stale processing recovery across an API restart. Use `npm run test:e2e:smoke` for the happy-path smoke scenario.

## Fast MVP plan alignment

All MVP/Definition of Done items in `SEPAY_SANDBOX_FAST_MVP_PLAN.md` are implemented and regression-tested:

- Compose starts API and PostgreSQL from an empty volume; migration and seed run automatically.
- Account and webhook configuration, incoming transaction simulation, server-side code extraction, atomic balance/transaction/delivery writes, payload snapshot, API-key header, timeout, retry, attempt history, replay, and restart recovery are present.
- API keys are write-only in responses and excluded from attempt/application logs.
- The browser covers simulator, direct VietQR preview, delivery polling/detail/replay, settings, command palette, and VI/EN localization.
- Unit, integration, browser E2E, clean-volume Compose, and smoke checks cover the critical path.

The fast plan explicitly keeps post-MVP work out of the release. The current architecture already includes basic literal-IP target blocking, atomic multi-worker claims, and stale-lease recovery because they fit the PostgreSQL queue without changing the API contract.

## VietQR behavior

Only `acc` and `bank` are required. The browser uses `URLSearchParams` for `amount`, ASCII `des`, `template`, `showinfo`, `fullacc`, `holder`, and `store`; it never concatenates a query string manually. Holder text is normalized to uppercase ASCII and limited to 80 characters. This follows the [official SePay VietQR image guide](https://docs.sepay.vn/tao-qr-code-vietqr-dong.html). The displayed image is a direct `<img>` request to VietQR, so availability and browser download behavior depend on `vietqr.app`. This sandbox does not generate QR codes, validate a real bank account, or prove payment.

## Post-MVP backlog

These items remain intentionally unimplemented because this release is a trusted-network test sandbox, and adding them would expand the established Parts 1–3 contract or require production infrastructure:

### P1 — Required before public deployment

- Secret encryption/rotation, HMAC-SHA256 signatures, API authentication/authorization, tenant isolation, rate limiting, and audit logs. They require a key-management and identity model that the local MVP deliberately does not have.
- DNS-aware SSRF protection, redirect/rebinding defense, metadata blocking, and an egress allowlist. The current guard handles localhost and private literal IPs only; production DNS policy belongs at both application and network layers.
- Dedicated worker topology and production operations. PostgreSQL claims and stale-lease recovery already support concurrency, but deployment scaling, metrics, tracing, alerts, retention, backup/restore, and load/chaos validation remain environment-specific.

### P2 — Broader test simulation

- Multiple prioritized payment-code patterns; account/prefix/event webhook filters; incoming underpayment/overpayment and outgoing transactions; strict receiver-response mode; configurable receiver faults; and fixture/scenario import-export. These change simulation semantics and are not needed for the current incoming-transfer vertical slice.
- `POST /api/webhooks/:id/test` is already implemented and does not create a transaction; it is the one P2 item that fit the current architecture without changing the core flow.

### P3 — Experience and platform

- Socket.IO realtime, dashboards/analytics, cursor pagination, complete OpenAPI/SDK generation, JSON storage mode, login, multi-tenancy, and audit UI. Polling, offset pagination, PostgreSQL, and the single-workbench UI satisfy the MVP while keeping state durable and behavior easy to test.

Also consider a stricter Content Security Policy if hosted publicly. The Google Fonts and direct `vietqr.app` image origins must be represented deliberately rather than opened with a broad wildcard.
