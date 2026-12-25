import { type Seniority } from "@/lib/domain/classify-seniority";
import {
  MAX_INSIGHT_MIN_YEARS,
  MAX_INSIGHT_NICE_TO_HAVE_SKILLS,
  MAX_INSIGHT_REQUIRED_SKILLS,
  MAX_INSIGHT_REQUIREMENTS,
} from "@/lib/domain/job-insight-limits";
import { findSkills } from "@/lib/domain/skills-dictionary";

export type SeniorityHint = Exclude<Seniority, "unknown">;

export type JobInsights = {
  requiredSkills: string[];
  niceToHaveSkills: string[];
  requirements: string[];
  minYearsRequired: number | null;
  seniorityHint: SeniorityHint | null;
};

export const JOB_INSIGHTS_EXTRACTOR = "rules";
export const MAX_INSIGHT_REQUIREMENT_LENGTH = 160;

const MAX_INPUT_CHARACTERS = 30_000;
const MAX_HEADING_LENGTH = 70;
const MAX_HEADING_WORDS = 9;
const ELLIPSIS = "…";

type SectionKind = "intro" | "required" | "nice" | "duties" | "stop" | "other";

type Section = { kind: SectionKind; lines: string[] };

const NICE_HEADING =
  /nice[ -]to[ -]haves?|bonus|desirable|preferred|a plus|plus points|would be great|great to have|good to have|extra credit|added advantage|even better|not required/u;
const STOP_HEADING =
  /benefit|what we offer|in it for you|perks|compensation|salary|interview|hiring process|our process|recruitment|diversity|equal opportunit|inclusion|about us|who we are|our story|about the company|why join|life at|how to apply|privacy|approach to ai/u;
const REQUIRED_HEADING =
  /requirement|what you('ll| will)? (bring|need|have)|you should apply|about you|who you are|looking for|you have|you'll have|you will have|you bring|skills|qualifications|experience|essential|must[ -]haves?|toolkit|your profile|ideal candidate|we('d| would) love|competenc/u;
const DUTIES_HEADING =
  /what you('ll| will) (do|be doing|be working on|work on|own)|responsibilit|day[ -]to[ -]day|the role|your role|your impact|tech stack|our stack|technolog|tools we use|what you('ll| will) achieve/u;
const BULLET_PREFIX = /^(?:[-•*▪●◦]|\d{1,2}[.)])\s+/u;
const SENTENCE_END = /[.!]$/u;
const HEADING_DECORATION = /[^\p{L}\p{N}' -]/gu;

const NUMBER_WORDS: ReadonlyMap<string, string> = new Map([
  ["one", "1"],
  ["two", "2"],
  ["three", "3"],
  ["four", "4"],
  ["five", "5"],
  ["six", "6"],
  ["seven", "7"],
  ["eight", "8"],
  ["nine", "9"],
  ["ten", "10"],
  ["eleven", "11"],
  ["twelve", "12"],
  ["fifteen", "15"],
]);
const NUMBER_WORD_PATTERN = new RegExp(
  `\\b(${[...NUMBER_WORDS.keys()].join("|")})\\b`,
  "giu",
);
const YEARS_PATTERN =
  /(?<![\d.])(\d{1,2})\s*(\+|\s+or\s+more)?\s*(?:(?:-|–|to)\s*\d{1,2}\s*\+?\s*)?(?:years?|yrs?)\b(?!\s*old)(?:['’])?/giu;
const YEARS_LEAD_IN =
  /(?:at least|minimum(?: of)?|min\.?|over|more than)\s*$/iu;
const YEARS_LOOKBEHIND_CHARACTERS = 20;
const YEARS_LOOKAHEAD_CHARACTERS = 50;
const YEARS_EXPERIENCE_CONTEXT =
  /^\s*(?:of\s|experience|exp\b|[^.\n]{0,40}\bexperience\b|in\s+(?:a|an)\s)/iu;

const SENIORITY_PATTERN =
  /\b(senior|junior|graduate|entry[- ]level|mid[- ]level|principal|staff|lead|intern)\s+(?:[\p{L}/-]+\s+)?(engineers?|developers?|roles?|positions?|level|candidates?|scientists?|analysts?|designers?|architects?)\b/giu;
const SENIORITY_WORDS: ReadonlyMap<string, SeniorityHint> = new Map([
  ["senior", "senior"],
  ["junior", "junior"],
  ["graduate", "junior"],
  ["entry level", "junior"],
  ["entry-level", "junior"],
  ["mid level", "mid"],
  ["mid-level", "mid"],
  ["principal", "lead"],
  ["staff", "lead"],
  ["lead", "lead"],
  ["intern", "intern"],
]);

function headingText(line: string): string {
  return line
    .replace(/’/gu, "'")
    .replace(HEADING_DECORATION, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

function looksLikeHeading(line: string): boolean {
  if (line === "" || BULLET_PREFIX.test(line) || SENTENCE_END.test(line)) {
    return false;
  }
  const text = headingText(line);
  return (
    text !== "" &&
    line.length <= MAX_HEADING_LENGTH &&
    text.split(" ").length <= MAX_HEADING_WORDS
  );
}

function classifyHeading(line: string): SectionKind | null {
  if (!looksLikeHeading(line)) return null;
  const text = headingText(line).toLowerCase();
  if (NICE_HEADING.test(text)) return "nice";
  if (STOP_HEADING.test(text)) return "stop";
  if (DUTIES_HEADING.test(text)) return "duties";
  if (REQUIRED_HEADING.test(text)) return "required";
  return line.trim().endsWith(":") || text.split(" ").length <= 4
    ? "other"
    : null;
}

function splitSections(description: string): Section[] {
  const sections: Section[] = [{ kind: "intro", lines: [] }];
  for (const rawLine of description
    .slice(0, MAX_INPUT_CHARACTERS)
    .split("\n")) {
    const line = rawLine.trim();
    const kind = classifyHeading(line);
    if (kind) {
      sections.push({ kind, lines: [] });
    } else if (line !== "") {
      sections[sections.length - 1].lines.push(line);
    }
  }
  return sections;
}

function textOf(sections: readonly Section[], kinds: readonly SectionKind[]) {
  const lines: string[] = [];
  for (const section of sections) {
    if (kinds.includes(section.kind)) lines.push(...section.lines);
  }
  return lines.join("\n");
}

function withoutSkills(
  skills: readonly string[],
  excluded: readonly string[],
): string[] {
  return skills.filter((name) => !excluded.includes(name));
}

export function truncateRequirement(text: string): string {
  if (text.length <= MAX_INSIGHT_REQUIREMENT_LENGTH) return text;
  const room = MAX_INSIGHT_REQUIREMENT_LENGTH - ELLIPSIS.length;
  const cut = text.slice(0, room);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trimEnd()}${ELLIPSIS}`;
}

function requirementBullets(sections: readonly Section[]): string[] {
  const bullets: string[] = [];
  for (const section of sections) {
    if (section.kind !== "required") continue;
    for (const line of section.lines) {
      if (!BULLET_PREFIX.test(line)) continue;
      const text = line.replace(BULLET_PREFIX, "").replace(/\s+/gu, " ").trim();
      if (text !== "") bullets.push(truncateRequirement(text));
    }
  }
  return bullets.slice(0, MAX_INSIGHT_REQUIREMENTS);
}

function isExperienceRequirement(text: string, match: RegExpExecArray) {
  const before = text.slice(
    Math.max(0, match.index - YEARS_LOOKBEHIND_CHARACTERS),
    match.index,
  );
  const after = text.slice(
    match.index + match[0].length,
    match.index + match[0].length + YEARS_LOOKAHEAD_CHARACTERS,
  );
  return (
    Boolean(match[2]) ||
    YEARS_LEAD_IN.test(before) ||
    YEARS_EXPERIENCE_CONTEXT.test(after)
  );
}

export function parseMinYearsRequired(text: string): number | null {
  const withDigits = text.replace(
    NUMBER_WORD_PATTERN,
    (word) => NUMBER_WORDS.get(word.toLowerCase()) ?? word,
  );
  let smallest: number | null = null;
  for (const match of withDigits.matchAll(YEARS_PATTERN)) {
    if (!isExperienceRequirement(withDigits, match)) continue;
    const years = Math.min(Number(match[1]), MAX_INSIGHT_MIN_YEARS);
    if (smallest === null || years < smallest) smallest = years;
  }
  return smallest;
}

export function findSeniorityHint(text: string): SeniorityHint | null {
  const counts = new Map<SeniorityHint, number>();
  let first: SeniorityHint | null = null;
  for (const match of text.matchAll(SENIORITY_PATTERN)) {
    const hint = SENIORITY_WORDS.get(
      match[1].toLowerCase().replace(/\s+/gu, " "),
    );
    if (!hint) continue;
    first ??= hint;
    counts.set(hint, (counts.get(hint) ?? 0) + 1);
  }
  let best = first;
  for (const [hint, count] of counts) {
    if (best && count > (counts.get(best) ?? 0)) best = hint;
  }
  return best;
}

export function extractJobInsights(description: string): JobInsights {
  const sections = splitSections(description);
  const hasRequiredSection = sections.some(
    (section) => section.kind === "required",
  );
  const niceSkills = findSkills(textOf(sections, ["nice"]));
  const requiredSkills = hasRequiredSection
    ? findSkills(textOf(sections, ["required"]))
    : withoutSkills(
        findSkills(textOf(sections, ["intro", "duties", "other"])),
        niceSkills,
      );
  const dutySkills = hasRequiredSection
    ? findSkills(textOf(sections, ["duties"]))
    : [];
  const niceToHaveSkills = withoutSkills(
    [...niceSkills, ...withoutSkills(dutySkills, niceSkills)],
    requiredSkills,
  );
  const relevantText = textOf(sections, [
    "intro",
    "required",
    "nice",
    "duties",
    "other",
  ]);
  return {
    requiredSkills: requiredSkills.slice(0, MAX_INSIGHT_REQUIRED_SKILLS),
    niceToHaveSkills: niceToHaveSkills.slice(
      0,
      MAX_INSIGHT_NICE_TO_HAVE_SKILLS,
    ),
    requirements: requirementBullets(sections),
    minYearsRequired: parseMinYearsRequired(
      textOf(sections, ["intro", "required", "nice", "duties", "other"]),
    ),
    seniorityHint: findSeniorityHint(relevantText),
  };
}
