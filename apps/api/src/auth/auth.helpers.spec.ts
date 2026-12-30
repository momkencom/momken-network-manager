import { isValidTenantSlug, normalizeEmail } from "./auth.helpers";

describe("authentication input helpers", () => {
  it("normalizes email addresses before lookup", () => {
    expect(normalizeEmail("  ADMIN@Example.COM ")).toBe("admin@example.com");
  });

  it.each(["mnm", "sanaa-isp", "wisp-01"])("accepts a valid tenant slug: %s", (slug) => {
    expect(isValidTenantSlug(slug)).toBe(true);
  });

  it.each(["", "ab", "-sanaa", "sanaa-", "Sanaa", "two words", "a".repeat(51)])(
    "rejects an invalid tenant slug: %s",
    (slug) => {
      expect(isValidTenantSlug(slug)).toBe(false);
    }
  );
});
