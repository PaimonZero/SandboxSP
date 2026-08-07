import { env } from "../config/env.js";

export interface TransactionPayloadSource {
  id: number;
  gateway: string;
  transactionDate: Date;
  accountNumber: string;
  subAccount: string;
  code: string | null;
  content: string;
  transferType: "in";
  description: string;
  transferAmount: number;
  accumulated: number;
  referenceCode: string;
}

export interface SePayPayload {
  id: number;
  gateway: string;
  transactionDate: string;
  accountNumber: string;
  subAccount: string;
  code: string | null;
  content: string;
  transferType: "in";
  description: string;
  transferAmount: number;
  accumulated: number;
  referenceCode: string;
}

/** Formats transaction timestamps in the configured SePay-compatible wall-clock timezone. */
export function formatTransactionDate(
  date: Date,
  timezone = env.TRANSACTION_TIMEZONE,
): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")}:${part("second")}`;
}

/** Maps the immutable transaction snapshot to the public SePay-compatible contract. */
export function mapTransactionPayload(
  source: TransactionPayloadSource,
  timezone = env.TRANSACTION_TIMEZONE,
): SePayPayload {
  return {
    id: source.id,
    gateway: source.gateway,
    transactionDate: formatTransactionDate(source.transactionDate, timezone),
    accountNumber: source.accountNumber,
    subAccount: source.subAccount,
    code: source.code,
    content: source.content,
    transferType: source.transferType,
    description: source.description,
    transferAmount: source.transferAmount,
    accumulated: source.accumulated,
    referenceCode: source.referenceCode,
  };
}
