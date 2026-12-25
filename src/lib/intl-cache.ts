// Intl.DateTimeFormat construction is measurable per request. Formatters are
// immutable, so cache them per locale + options, bounded by distinct zones.
const formatters = new Map<string, Intl.DateTimeFormat>();
const LIMIT = 256;

export function dateTimeFormat(
  locale: string,
  options: Intl.DateTimeFormatOptions,
) {
  const key = locale + "\u0000" + JSON.stringify(options);
  let formatter = formatters.get(key);
  if (!formatter) {
    if (formatters.size >= LIMIT) {
      const oldest = formatters.keys().next().value;
      if (oldest !== undefined) formatters.delete(oldest);
    }
    formatter = new Intl.DateTimeFormat(locale, options);
    formatters.set(key, formatter);
  }
  return formatter;
}
