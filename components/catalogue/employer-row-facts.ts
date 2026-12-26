import type { DirectoryRow } from "@/lib/domain/employer-browse";

const FACT_SEPARATOR = " · ";

const poundsFormat = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  maximumFractionDigits: 0,
});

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
