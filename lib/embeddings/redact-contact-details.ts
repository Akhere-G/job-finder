const DOMAIN_PATTERN = /\b(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?/gi;

const TECHNOLOGY_NAMES_THAT_LOOK_LIKE_DOMAINS: ReadonlySet<string> = new Set([
  "node.js",
  "next.js",
  "vue.js",
  "nuxt.js",
  "express.js",
  "three.js",
  "d3.js",
  "chart.js",
  "asp.net",
  "socket.io",
]);

const CONTACT_DETAIL_PATTERNS: readonly RegExp[] = [
  /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi,
  /\bhttps?:\/\/\S+/gi,
  /(?<![\w@])@[a-z0-9_]+(?:[.-][a-z0-9_]+)*(?![\w/])/gi,
  /\+\d[\d\s().-]{7,}\d/g,
  /\b00\d{2}[\s-]?\d{1,4}[\s-]?\d{3,4}[\s-]?\d{3,4}\b/g,
  /\b44\d{9,10}\b/g,
  /\b1[\s.-]\d{3}[\s.-]\d{3}[\s.-]\d{4}\b/g,
  /\(\d{3}\)\s?\d{3}[\s.-]\d{4}\b/g,
  /\(0\d{2,4}\)\s?\d{3,4}[\s-]?\d{3,4}\b/g,
  /\b0\d{2,4}[\s-]?\d{3,4}[\s-]?\d{3,4}\b/g,
  /\b\d{3}[.-]\d{3}[.-]\d{4}\b/g,
];

const NAME_BOUNDARY_BEFORE = "(?<![\\p{L}\\p{N}_])";
const NAME_BOUNDARY_AFTER = "(?![\\p{L}\\p{N}_])";

export type RedactionOptions = { knownNames: readonly string[] };

const EMAIL_SEPARATOR = "@";
const NAME_SEPARATOR = /\s+/;

export function knownNamesFor({
  name,
  email,
}: {
  name: string;
  email: string;
}): string[] {
  const fullName = name.trim();
  const nameParts =
    fullName === "" ? [] : [fullName, ...fullName.split(NAME_SEPARATOR)];
  const localPart = email.split(EMAIL_SEPARATOR)[0];
  return [...nameParts, email, localPart];
}

function escapeForPattern(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function namePattern(name: string): string {
  return name.split(/\s+/).map(escapeForPattern).join("\\s+");
}

function removeKnownNames(text: string, knownNames: readonly string[]): string {
  const names = knownNames
    .map((name) => name.trim())
    .filter((name) => name.length > 0)
    .sort((first, second) => second.length - first.length);
  if (names.length === 0) return text;
  const alternatives = names.map(namePattern).join("|");
  const pattern = new RegExp(
    `${NAME_BOUNDARY_BEFORE}(?:${alternatives})${NAME_BOUNDARY_AFTER}`,
    "giu",
  );
  return text.replace(pattern, "");
}

function removeDomains(text: string): string {
  return text.replace(DOMAIN_PATTERN, (match) => {
    const host = match.split("/")[0].toLowerCase();
    return TECHNOLOGY_NAMES_THAT_LOOK_LIKE_DOMAINS.has(host) ? match : "";
  });
}

export function redactContactDetails(
  text: string,
  { knownNames }: RedactionOptions,
): string {
  let redacted = text;
  for (const pattern of CONTACT_DETAIL_PATTERNS) {
    redacted = redacted.replace(pattern, "");
  }
  return removeKnownNames(removeDomains(redacted), knownNames);
}
