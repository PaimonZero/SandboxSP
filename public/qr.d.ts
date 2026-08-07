export interface VietQrInput {
  acc?: unknown;
  bank?: unknown;
  amount?: unknown;
  des?: unknown;
  template?: unknown;
  showinfo?: unknown;
  fullacc?: unknown;
  holder?: unknown;
  store?: unknown;
}
export const QR_BASE_URL: string;
export const QR_TEMPLATES: string[];
export function toAsciiDescription(value: unknown): string;
export function buildVietQrUrl(
  input: VietQrInput,
  options?: { download?: boolean },
): string | null;
