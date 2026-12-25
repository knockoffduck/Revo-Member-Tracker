export const DEFAULT_TIMEZONE = "Australia/Perth";

const validated = new Map<string, string>();
const VALIDATED_LIMIT = 128;

export function safeTimeZone(value: string | null | undefined): string {
  const candidate = value?.trim() || DEFAULT_TIMEZONE;
  const cached = validated.get(candidate);
  if (cached) return cached;
  let result = DEFAULT_TIMEZONE;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: candidate });
    result = candidate;
  } catch {
    // Fall through to the default timezone for invalid IANA names.
  }
  if (validated.size >= VALIDATED_LIMIT) {
    const oldest = validated.keys().next().value;
    if (oldest !== undefined) validated.delete(oldest);
  }
  validated.set(candidate, result);
  return result;
}
