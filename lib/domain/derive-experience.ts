import { matchRoleTitle } from "./role-families";
import {
  seniorityForYears,
  type KnownSeniority,
} from "./scoring/seniority-fit";

export type ExperiencePeriod = {
  title: string;
  startMonth: string;
  endMonth: string | null;
};

export type RoleYears = { role: string; years: number };

export type DerivedExperience = {
  totalMonths: number;
  totalYears: number;
  band: KnownSeniority | null;
  roleYears: RoleYears[];
};

type MonthRange = { start: number; end: number };

const MONTHS_PER_YEAR = 12;
const MONTH_PATTERN = /^(\d{4})-(\d{2})$/;

function monthIndex(month: string): number {
  const match = MONTH_PATTERN.exec(month);
  if (!match) return Number.NaN;
  return Number(match[1]) * MONTHS_PER_YEAR + Number(match[2]) - 1;
}

function currentMonthIndex(today: Date): number {
  return today.getUTCFullYear() * MONTHS_PER_YEAR + today.getUTCMonth();
}

function toRange(
  period: ExperiencePeriod,
  lastMonth: number,
): MonthRange | null {
  const start = monthIndex(period.startMonth);
  const end = Math.min(
    period.endMonth === null ? lastMonth : monthIndex(period.endMonth),
    lastMonth,
  );
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
  return { start, end };
}

function mergedMonths(
  periods: readonly ExperiencePeriod[],
  lastMonth: number,
): number {
  const ranges: MonthRange[] = [];
  for (const period of periods) {
    const range = toRange(period, lastMonth);
    if (range) ranges.push(range);
  }
  ranges.sort((left, right) => left.start - right.start);

  let total = 0;
  let current: MonthRange | null = null;
  for (const range of ranges) {
    if (current && range.start <= current.end + 1) {
      current.end = Math.max(current.end, range.end);
      continue;
    }
    if (current) total += current.end - current.start + 1;
    current = { ...range };
  }
  if (current) total += current.end - current.start + 1;
  return total;
}

function wholeYears(months: number): number {
  return Math.floor(months / MONTHS_PER_YEAR);
}

function yearsForRole(
  role: string,
  periods: readonly ExperiencePeriod[],
  lastMonth: number,
): number {
  const matching: ExperiencePeriod[] = [];
  for (const period of periods) {
    if (matchRoleTitle(role, period.title).kind !== "none") {
      matching.push(period);
    }
  }
  return wholeYears(mergedMonths(matching, lastMonth));
}

export function deriveExperience(
  periods: readonly ExperiencePeriod[],
  targetRoles: readonly string[],
  today: Date,
): DerivedExperience {
  const lastMonth = currentMonthIndex(today);
  const totalMonths = mergedMonths(periods, lastMonth);
  const totalYears = wholeYears(totalMonths);
  const roleYears: RoleYears[] = [];
  for (const role of targetRoles) {
    roleYears.push({ role, years: yearsForRole(role, periods, lastMonth) });
  }
  return {
    totalMonths,
    totalYears,
    band: totalMonths === 0 ? null : seniorityForYears(totalYears),
    roleYears,
  };
}
