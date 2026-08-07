export const STORAGE_KEY: string;
export const SUPPORTED_LOCALES: string[];
export const messages: Record<string, Record<string, string>>;
export function resolveInitialLocale(
  storedLocale: unknown,
  browserLocale: unknown,
): "vi" | "en";
export function getLocale(): "vi" | "en";
export function setLocale(
  locale: unknown,
  options?: { persist?: boolean },
): "vi" | "en";
export function t(key: string, values?: Record<string, unknown>): string;
export function applyTranslations(root?: Document | Element): void;
export function localeTag(): "vi-VN" | "en-US";
