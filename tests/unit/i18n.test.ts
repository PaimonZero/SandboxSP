import { describe, expect, it } from "vitest";
import { resolveInitialLocale } from "../../public/i18n.js";

describe("locale resolution", () => {
  it("prioritizes a persisted supported locale", () => {
    expect(resolveInitialLocale("vi", "en-US")).toBe("vi");
    expect(resolveInitialLocale("en", "vi-VN")).toBe("en");
  });

  it("uses browser English and falls back to Vietnamese otherwise", () => {
    expect(resolveInitialLocale(null, "en-GB")).toBe("en");
    expect(resolveInitialLocale(null, "vi-VN")).toBe("vi");
    expect(resolveInitialLocale("fr", "fr-FR")).toBe("vi");
    expect(resolveInitialLocale(null, undefined)).toBe("vi");
  });
});
