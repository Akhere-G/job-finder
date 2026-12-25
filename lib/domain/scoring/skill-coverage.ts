import { normaliseText } from "../normalise-text";
import { containsPhrase } from "../text-match";
import type {
  Contribution,
  RulesV2Weights,
  ScorableJob,
} from "./scoring-types";

const MAX_HEADING_LENGTH = 80;
const REQUIREMENTS_HEADING =
  /\b(requirements|qualifications|what you('|’)ll (need|bring)|about you|you have|must have)\b/i;
const END_HEADING = /\b(benefits|what we offer|perks|about us)\b/i;

const listFormat = new Intl.ListFormat("en-GB");

function isHeading(line: string, pattern: RegExp): boolean {
  const trimmed = line.trim();
  return trimmed.length <= MAX_HEADING_LENGTH && pattern.test(trimmed);
}

export function splitRequirements(description: string): {
  requirements: string;
  rest: string;
} {
  const lines = description.split("\n");
  const start = lines.findIndex((line) =>
    isHeading(line, REQUIREMENTS_HEADING),
  );
  if (start === -1) return { requirements: "", rest: description };
  const after = lines.slice(start + 1);
  const endOffset = after.findIndex((line) => isHeading(line, END_HEADING));
  const end = endOffset === -1 ? lines.length : start + 1 + endOffset;
  return {
    requirements: lines
      .slice(start + 1, end)
      .join("\n")
      .trim(),
    rest: [...lines.slice(0, start), ...lines.slice(end)].join("\n").trim(),
  };
}

type Place = "title" | "requirements" | "rest";

export function skillCoverage(
  skills: readonly string[],
  job: Pick<ScorableJob, "title" | "description">,
  weights: RulesV2Weights,
): Contribution | undefined {
  const { requirements, rest } = splitRequirements(job.description ?? "");
  const texts: [Place, string, number][] = [
    ["title", normaliseText(job.title), weights.skillInTitle],
    ["requirements", normaliseText(requirements), weights.skillInRequirements],
    ["rest", normaliseText(rest), weights.skillInDescription],
  ];
  const found = new Map<
    string,
    { skill: string; place: Place; points: number }
  >();
  for (const skill of skills) {
    const phrase = normaliseText(skill);
    if (found.has(phrase)) continue;
    const place = texts.find(([, text]) => containsPhrase(text, phrase));
    if (place) found.set(phrase, { skill, place: place[0], points: place[2] });
  }
  if (!found.size) return;

  const matches = [...found.values()];
  const asked = matches.filter((match) => match.place !== "rest");
  const reason = asked.length
    ? `Asks for ${listFormat.format(asked.map((match) => match.skill))}`
    : `Description mentions ${listFormat.format(matches.map((match) => match.skill))}`;
  const points = matches.reduce((total, match) => total + match.points, 0);
  return {
    feature: "skills",
    points: Math.min(points, weights.maxSkills),
    reason,
    confirms: "skills",
  };
}
