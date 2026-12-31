import { normalizeEmail } from "./auth.helpers";

describe("normalizeEmail", () => {
  it("trims whitespace and lowercases email addresses", () => {
    expect(normalizeEmail("  USER@EXAMPLE.COM ")).toBe("user@example.com");
  });
});
