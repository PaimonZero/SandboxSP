export const QR_BASE_URL = "https://vietqr.app/img?";
export const QR_TEMPLATES = ["compact", "qronly", "standee"];

/** Converts Vietnamese text to the ASCII description accepted by VietQR. */
export function toAsciiDescription(value) {
  return String(value ?? "")
    .replace(/[đĐ]/g, (character) => (character === "đ" ? "d" : "D"))
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .replace(/[^\x20-\x7E]/g, "")
    .trim();
}

/** Builds a safely encoded VietQR image URL without proxying account data. */
export function buildVietQrUrl(input, { download = false } = {}) {
  const account = String(input.acc ?? "").trim();
  const bank = String(input.bank ?? "").trim();
  if (!account || !bank) return null;

  const params = new URLSearchParams({ acc: account, bank });
  const amount = Number(input.amount);
  if (Number.isSafeInteger(amount) && amount > 0) {
    params.set("amount", String(amount));
  }
  const description = toAsciiDescription(input.des);
  if (description) params.set("des", description);
  if (QR_TEMPLATES.includes(input.template)) {
    params.set("template", input.template);
  }
  if (input.showinfo) params.set("showinfo", "true");
  if (input.fullacc) params.set("fullacc", "true");
  const holder = toAsciiDescription(input.holder).toUpperCase().slice(0, 80);
  if (holder) params.set("holder", holder);
  const storeName = String(input.store ?? "")
    .trim()
    .slice(0, 80);
  if (storeName) params.set("store", storeName);
  if (download) params.set("download", "true");
  return `${QR_BASE_URL}${params.toString()}`;
}
