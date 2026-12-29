const CANONICAL_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isCanonicalUuid(value: string | null | undefined): boolean {
  if (!value) return false;
  return CANONICAL_UUID_RE.test(value.trim());
}
