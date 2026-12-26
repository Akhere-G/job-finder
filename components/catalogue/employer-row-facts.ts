import type { DirectoryRow } from "@/lib/domain/employer-browse";
import { SECTOR_LABELS, SIZE_BAND_LABELS } from "@/lib/domain/employer-profile";

const FACT_SEPARATOR = " · ";

const poundsFormat = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  maximumFractionDigits: 0,
});

export function httpsWebsiteHref(url: string | null): string | null {
  if (!url || !URL.canParse(url)) return null;
  const parsed = new URL(url);
  return parsed.protocol === "https:" ? parsed.href : null;
}

const checkDateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

type EmployerProfileFacts = Pick<
  DirectoryRow,
  "sector" | "sizeBand" | "sponsorRegister"
>;

export function profileLabel(row: EmployerProfileFacts): string {
  const size = SIZE_BAND_LABELS[row.sizeBand];
  if (!row.sector) return size;
  return `${SECTOR_LABELS[row.sector]}${FACT_SEPARATOR}${size}`;
}

export function sponsorLabel(row: EmployerProfileFacts): string | null {
  if (!row.sponsorRegister?.listed) return null;
  const checkedOn = new Date(`${row.sponsorRegister.checkedOn}T00:00:00Z`);
  return `On the UK visa sponsor register (checked ${checkDateFormat.format(checkedOn)})`;
}

function plural(count: number, singular: string, pluralWord: string) {
  return count === 1 ? singular : pluralWord;
}

export function rolesLabel(row: DirectoryRow, filtered: boolean): string {
  if (filtered) {
    return `${row.summary.roleCount} of ${row.totalRoleCount} open UK roles match`;
  }
  const count = row.totalRoleCount;
  if (count === 0) return "No open UK roles right now";
  return `${count} open UK ${plural(count, "role", "roles")}`;
}

export function workModeLabel(row: DirectoryRow): string | null {
  const parts: string[] = [];
  const { remoteCount, hybridCount, inOfficeCount } = row.summary;
  if (remoteCount > 0) parts.push(`${remoteCount} remote`);
  if (hybridCount > 0) parts.push(`${hybridCount} hybrid`);
  if (inOfficeCount > 0) parts.push(`${inOfficeCount} in office`);
  return parts.length > 0 ? parts.join(FACT_SEPARATOR) : null;
}

export function payLabel(row: DirectoryRow): string | null {
  const { payCount, topYearlyPay } = row.summary;
  if (payCount === 0) return null;
  const shows = `${payCount} ${plural(payCount, "shows", "show")} pay`;
  if (topYearlyPay === null) return shows;
  return `${shows}, up to ${poundsFormat.format(topYearlyPay)} a year`;
}

export function skillsLabel(row: DirectoryRow): string | null {
  const { topSkills } = row.summary;
  return topSkills.length > 0 ? `Skills: ${topSkills.join(", ")}` : null;
}
