/** Spreadsheet-safe CSV cell. A leading = + - or @ is neutralized, then quoted if needed. */
export function csvCell(value: string | number | boolean | null | undefined): string {
  const raw = value == null ? "" : String(value);
  const text = raw.replaceAll("\r", " ").replaceAll("\n", " ").replaceAll("\t", " ");
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  if (/[",]/.test(safe)) return `"${safe.replaceAll('"', '""')}"`;
  return safe;
}
