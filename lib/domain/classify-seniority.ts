export type Seniority =
  "intern" | "junior" | "mid" | "senior" | "lead" | "unknown";

const SENIORITY_RULES: readonly { seniority: Seniority; pattern: RegExp }[] = [
  { seniority: "intern", pattern: /\b(intern|internship|placement)\b/i },
  { seniority: "lead", pattern: /\b(lead|principal|staff|head of)\b/i },
  { seniority: "senior", pattern: /\b(senior|sr)\b/i },
  { seniority: "junior", pattern: /\b(junior|jr|entry[- ]level)\b/i },
  { seniority: "mid", pattern: /\b(mid|mid[- ]level|intermediate)\b/i },
];

export function classifySeniority(title: string): Seniority {
  for (const rule of SENIORITY_RULES) {
    if (rule.pattern.test(title)) return rule.seniority;
  }
  return "unknown";
}
