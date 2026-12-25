import { createHash } from "node:crypto";
import type { NormalisedJob } from "@/lib/ats/job-schema";
import { pluralYears } from "@/lib/domain/plural-years";
import {
  redactContactDetails,
  type RedactionOptions,
} from "./redact-contact-details";

export const MAX_JOB_DESCRIPTION_CHARACTERS = 12_000;

const HIGH_SURROGATE_MIN = 0xd800;
const HIGH_SURROGATE_MAX = 0xdbff;

const LIST_SEPARATOR = ", ";

export type ProfileEmbeddingInput = {
  summary: string | null;
  skills: readonly string[];
  yearsExperience: number | null;
};

export type SearchEmbeddingRole = {
  title: string;
  yearsExperience?: number | null;
};

export type SearchEmbeddingInput = {
  roles: readonly SearchEmbeddingRole[];
  skills: readonly string[];
};

export function hashEmbeddingText(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

function joinLines(lines: readonly (string | null)[]): string {
  return lines.filter((line) => line !== null && line !== "").join("\n");
}

function listLine(label: string, items: readonly string[]): string | null {
  return items.length === 0 ? null : `${label}: ${items.join(LIST_SEPARATOR)}`;
}

function experienceLine(yearsExperience: number | null): string | null {
  return yearsExperience === null
    ? null
    : `Years of experience: ${yearsExperience}`;
}

function isHighSurrogate(codeUnit: number): boolean {
  return codeUnit >= HIGH_SURROGATE_MIN && codeUnit <= HIGH_SURROGATE_MAX;
}

function capDescription(description: string): string {
  if (description.length <= MAX_JOB_DESCRIPTION_CHARACTERS) return description;
  const cutsPair = isHighSurrogate(
    description.charCodeAt(MAX_JOB_DESCRIPTION_CHARACTERS - 1),
  );
  return description.slice(
    0,
    cutsPair
      ? MAX_JOB_DESCRIPTION_CHARACTERS - 1
      : MAX_JOB_DESCRIPTION_CHARACTERS,
  );
}

function redactedItems(
  items: readonly string[],
  redaction: RedactionOptions,
): string[] {
  const kept: string[] = [];
  for (const item of items) {
    const redacted = redactContactDetails(item, redaction).trim();
    if (redacted !== "") kept.push(redacted);
  }
  return kept;
}

export function buildJobEmbeddingText(
  job: Pick<NormalisedJob, "title" | "locationText" | "description">,
): string {
  const description = job.description ? capDescription(job.description) : null;
  return joinLines([
    job.title,
    job.locationText,
    description ? `\n${description}` : null,
  ]);
}

export function buildProfileEmbeddingText(
  profile: ProfileEmbeddingInput,
  redaction: RedactionOptions,
): string {
  const summary = redactContactDetails(profile.summary ?? "", redaction);
  return joinLines([
    summary.trim(),
    listLine("Skills", redactedItems(profile.skills, redaction)),
    experienceLine(profile.yearsExperience),
  ]);
}

function roleItems(
  roles: readonly SearchEmbeddingRole[],
  redaction: RedactionOptions,
): string[] {
  const items: string[] = [];
  for (const role of roles) {
    const title = redactContactDetails(role.title, redaction).trim();
    if (title === "") continue;
    items.push(
      role.yearsExperience === undefined || role.yearsExperience === null
        ? title
        : `${title} (${pluralYears(role.yearsExperience)})`,
    );
  }
  return items;
}

export function buildSearchEmbeddingText(
  criteria: SearchEmbeddingInput,
  redaction: RedactionOptions,
): string {
  return joinLines([
    listLine("Roles", roleItems(criteria.roles, redaction)),
    listLine("Skills", redactedItems(criteria.skills, redaction)),
  ]);
}

export type MatchProfileEmbeddingInput = {
  summary: string | null;
  experiences: readonly {
    title: string;
    description: string;
    skills: readonly string[];
  }[];
  projects: readonly {
    name: string;
    description: string;
    skills: readonly string[];
  }[];
  extraSkills: readonly string[];
};

const PROJECT_SHARE_OF_TEXT = 0.25;
const PROJECT_TO_REST_RATIO =
  PROJECT_SHARE_OF_TEXT / (1 - PROJECT_SHARE_OF_TEXT);

function sectionText(
  entries: readonly {
    heading: string;
    description: string;
    skills: readonly string[];
  }[],
  redaction: RedactionOptions,
): string {
  const lines: (string | null)[] = [];
  for (const entry of entries) {
    lines.push(redactContactDetails(entry.heading, redaction).trim());
    lines.push(redactContactDetails(entry.description, redaction).trim());
    lines.push(listLine("Skills", redactedItems(entry.skills, redaction)));
  }
  return joinLines(lines);
}

export function buildMatchProfileEmbeddingText(
  profile: MatchProfileEmbeddingInput,
  redaction: RedactionOptions,
): string {
  const experienceEntries = [];
  for (const experience of profile.experiences) {
    experienceEntries.push({ heading: experience.title, ...experience });
  }
  const projectEntries = [];
  for (const project of profile.projects) {
    projectEntries.push({ heading: project.name, ...project });
  }
  const rest = joinLines([
    sectionText(experienceEntries, redaction),
    listLine("Other skills", redactedItems(profile.extraSkills, redaction)),
    redactContactDetails(profile.summary ?? "", redaction).trim(),
  ]);
  const projectBudget = Math.floor(rest.length * PROJECT_TO_REST_RATIO);
  const projects = sectionText(projectEntries, redaction).slice(
    0,
    projectBudget,
  );
  return joinLines([rest, projects]);
}
