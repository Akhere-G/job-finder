import { matchRoleTitle } from "./role-families";

export type DatedExperience = {
  title: string;
  startMonth: string;
  endMonth: string | null;
  isCurrent: boolean;
};

type MonthRange = { start: number; end: number };

const MONTHS_PER_YEAR = 12;
const ISO_MONTH = /^(\d{4})-(\d{2})/u;

function monthIndex(isoDate: string): number | null {
  const match = ISO_MONTH.exec(isoDate);
  if (!match) return null;
  return Number(match[1]) * MONTHS_PER_YEAR + Number(match[2]) - 1;
}

function currentMonthIndex(now: Date): number {
  return now.getUTCFullYear() * MONTHS_PER_YEAR + now.getUTCMonth();
}

function toRange(experience: DatedExperience, now: Date): MonthRange | null {
  const start = monthIndex(experience.startMonth);
  if (start === null) return null;
  if (experience.isCurrent || experience.endMonth === null) {
    return { start, end: Math.max(start, currentMonthIndex(now)) };
  }
  const endMonth = monthIndex(experience.endMonth);
  if (endMonth === null) return null;
  return { start, end: Math.max(start, endMonth + 1) };
}

function mergedMonths(ranges: MonthRange[]): number {
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  let total = 0;
  let current: MonthRange | null = null;
  for (const range of sorted) {
    if (current && range.start <= current.end) {
      current.end = Math.max(current.end, range.end);
      continue;
    }
    if (current) total += current.end - current.start;
    current = { ...range };
  }
  if (current) total += current.end - current.start;
  return total;
}

function yearsOf(experiences: readonly DatedExperience[], now: Date): number {
  const ranges: MonthRange[] = [];
  for (const experience of experiences) {
    const range = toRange(experience, now);
    if (range) ranges.push(range);
  }
  return Math.floor(mergedMonths(ranges) / MONTHS_PER_YEAR);
}

export function totalYears(
  experiences: readonly DatedExperience[],
  now: Date,
): number {
  return yearsOf(experiences, now);
}

function experiencesInRole(
  experiences: readonly DatedExperience[],
  role: string,
): DatedExperience[] {
  const matching: DatedExperience[] = [];
  for (const experience of experiences) {
    if (matchRoleTitle(role, experience.title).kind !== "none") {
      matching.push(experience);
    }
  }
  return matching;
}

export type YearsForRole = { years: number; roleNeverHeld: boolean };

export function yearsForRole(
  experiences: readonly DatedExperience[],
  role: string | null,
  now: Date,
): YearsForRole {
  const inRole = role === null ? [] : experiencesInRole(experiences, role);
  if (inRole.length > 0) {
    return { years: yearsOf(inRole, now), roleNeverHeld: false };
  }
  return {
    years: yearsOf(experiences, now),
    roleNeverHeld: role !== null && experiences.length > 0,
  };
}

export type ExperienceSpan = { monthsWorked: number; monthsSinceEnded: number };

export function experienceSpan(
  experience: DatedExperience,
  now: Date,
): ExperienceSpan | null {
  const range = toRange(experience, now);
  if (!range) return null;
  return {
    monthsWorked: range.end - range.start,
    monthsSinceEnded: Math.max(0, currentMonthIndex(now) - range.end),
  };
}
