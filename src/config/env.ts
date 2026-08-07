import "dotenv/config";
import { z } from "zod";

const integerString = (defaultValue: string) =>
  z
    .string()
    .default(defaultValue)
    .transform((value) => Number(value))
    .pipe(z.number().int());

const booleanString = (defaultValue: string) =>
  z
    .string()
    .default(defaultValue)
    .transform((value) => value.toLowerCase())
    .pipe(z.enum(["true", "false"]))
    .transform((value) => value === "true");

const retryDelays = z
  .string()
  .default("5,15,30")
  .transform((value, context) => {
    const delays = value.split(",").map((item) => Number(item.trim()));
    if (
      delays.length === 0 ||
      delays.some((delay) => !Number.isInteger(delay) || delay < 0)
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Expected comma-separated non-negative integer seconds",
      });
      return z.NEVER;
    }
    return delays;
  });

const paymentCodeRegex = z
  .string()
  .default("\\bDH[0-9]{6,8}\\b")
  .refine((value) => {
    try {
      new RegExp(value, "i");
      return true;
    } catch {
      return false;
    }
  }, "Expected a valid JavaScript regular expression");

const timezone = z
  .string()
  .default("Asia/Ho_Chi_Minh")
  .refine((value) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, "Expected a valid IANA timezone");

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: integerString("3000").pipe(z.number().min(1).max(65535)),
  DATABASE_URL: z
    .string()
    .url()
    .default("postgresql://sepay:sepay@localhost:5432/sepay_sandbox"),
  DB_POOL_MAX: integerString("10").pipe(z.number().min(1).max(100)),
  WORKER_ENABLED: booleanString("true"),
  WORKER_POLL_INTERVAL_MS: integerString("1000").pipe(
    z.number().min(50).max(60_000),
  ),
  WORKER_BATCH_SIZE: integerString("10").pipe(z.number().min(1).max(100)),
  WEBHOOK_TIMEOUT_MS: integerString("5000").pipe(
    z.number().min(1).max(120_000),
  ),
  WEBHOOK_MAX_RESPONSE_BYTES: integerString("4096").pipe(
    z.number().min(128).max(1_048_576),
  ),
  WEBHOOK_RETRY_DELAYS_SECONDS: retryDelays,
  ALLOW_PRIVATE_WEBHOOK_TARGETS: booleanString("true"),
  PAYMENT_CODE_REGEX: paymentCodeRegex,
  TRANSACTION_TIMEZONE: timezone,
  PROCESSING_STALE_AFTER_MS: integerString("60000").pipe(
    z.number().min(1000).max(3_600_000),
  ),
  DEV_RECEIVER_ENABLED: booleanString("false"),
  SEED_ACCOUNT_GATEWAY: z.string().min(1).default("Vietcombank"),
  SEED_ACCOUNT_NUMBER: z.string().min(1).default("1017588888"),
  SEED_ACCOUNT_NAME: z.string().min(1).default("SEPAY SANDBOX"),
  SEED_ACCOUNT_BALANCE: integerString("100000000").pipe(
    z.number().min(0).safe(),
  ),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join(", ");
  throw new Error(`Invalid environment configuration: ${details}`);
}

export const env = parsed.data;
