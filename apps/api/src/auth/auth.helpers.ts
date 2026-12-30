export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidTenantSlug(value: string): boolean {
  return /^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])$/.test(value);
}
