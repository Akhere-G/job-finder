const PARSING_ORIGIN = "https://same-site.invalid";
const PRINTABLE_ASCII = /^[ -~]*$/;

export function safeNextPath(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("/")) return null;
  if (!PRINTABLE_ASCII.test(value)) return null;
  if (value.startsWith("//") || value.includes("\\")) return null;

  const { pathname } = new URL(value, PARSING_ORIGIN);
  return pathname.startsWith("//") ? null : value;
}
