import type { DatabaseWorkMode } from "./work-mode";

export type MatchDayHeading = { title: string; date: string | null };

export type MatchingProfileSummary = {
  targetRoles: readonly string[];
  minimumPay: number | null;
  payPeriod: string | null;
  homeTownName: string | null;
  maxDistanceMiles: number | null;
  workModes: readonly DatabaseWorkMode[];
};

const MS_PER_DAY = 86_400_000;
const DAYS_NAMED_BY_WEEKDAY = 7;
const YESTERDAY = 1;

const weekdayFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  timeZone: "UTC",
});
const shortDateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const shortWeekdayFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  timeZone: "UTC",
});
const poundsFormat = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  maximumFractionDigits: 0,
});

const PAY_PERIOD_WORDS: Record<string, string> = {
  year: "a year",
  day: "a day",
};

const WORK_MODE_WORDS: Record<DatabaseWorkMode, string> = {
  remote: "remote",
  hybrid: "hybrid",
  in_office: "in the office",
  unspecified: "",
};

function toUtcDate(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

function daysBetween(earlier: string, later: string): number {
  return Math.round(
    (toUtcDate(later).getTime() - toUtcDate(earlier).getTime()) / MS_PER_DAY,
  );
}

function datedWithWeekday(date: Date): string {
  return `${shortWeekdayFormat.format(date)} ${shortDateFormat.format(date)}`;
}

export function matchDayHeading(
  matchedOn: string,
  today: string,
): MatchDayHeading {
  const date = toUtcDate(matchedOn);
  const age = daysBetween(matchedOn, today);
  if (age <= 0) return { title: "Today", date: datedWithWeekday(date) };
  if (age === YESTERDAY) {
    return { title: "Yesterday", date: datedWithWeekday(date) };
  }
  if (age < DAYS_NAMED_BY_WEEKDAY) {
    return {
      title: weekdayFormat.format(date),
      date: shortDateFormat.format(date),
    };
  }
  return { title: datedWithWeekday(date), date: null };
}

export function matchDayCountLabel(count: number, isToday: boolean): string {
  if (isToday) return `${count} new`;
  return `${count} ${count === 1 ? "job" : "jobs"}`;
}

function payPhrase(minimumPay: number | null, payPeriod: string | null) {
  if (minimumPay === null || payPeriod === null) return null;
  const period = PAY_PERIOD_WORDS[payPeriod];
  if (!period) return null;
  return `${poundsFormat.format(minimumPay)}+ ${period}`;
}

function placePhrase(
  homeTownName: string | null,
  maxDistanceMiles: number | null,
) {
  if (homeTownName === null) return null;
  if (maxDistanceMiles === null) return "anywhere in the UK";
  return `within ${maxDistanceMiles} miles of ${homeTownName}`;
}

function workModePhrase(workModes: readonly DatabaseWorkMode[]) {
  const words: string[] = [];
  for (const mode of workModes) {
    const word = WORK_MODE_WORDS[mode];
    if (word) words.push(word);
  }
  if (words.length === 0) return null;
  return words.join(" or ");
}

export function describeMatchingProfile(
  summary: MatchingProfileSummary,
): string {
  const parts = [summary.targetRoles.join(", ")];
  const optional = [
    payPhrase(summary.minimumPay, summary.payPeriod),
    placePhrase(summary.homeTownName, summary.maxDistanceMiles),
    workModePhrase(summary.workModes),
  ];
  for (const part of optional) {
    if (part) parts.push(part);
  }
  return parts.join(" · ");
}
