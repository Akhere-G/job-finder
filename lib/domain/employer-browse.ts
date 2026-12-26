import type { LocationScope } from "./classify-location";
import type { Seniority } from "./classify-seniority";
import { findGazetteerPlace, isRemoteFriendly } from "./distance";
import { sortEmployersByName } from "./employer-directory";
import {
  SIZE_BAND_RANK,
  type CompanySizeBand,
  type EmployerSector,
  type KnownSizeBand,
  type SponsorRegisterCheck,
} from "./employer-profile";
import { matchRoleTitle } from "./role-families";
import { toApiWorkMode, type DatabaseWorkMode } from "./work-mode";

export const DIRECTORY_PAGE_SIZE = 20;
export const DIRECTORY_SORTS = [
  "name",
  "roles",
  "recent",
  "pay",
  "remote",
  "size",
] as const;
export const DIRECTORY_LEVELS = ["junior", "mid", "senior", "lead"] as const;

const TOP_SKILL_COUNT = 3;
const COMPARABLE_PAY_CURRENCY = "GBP";
const COMPARABLE_PAY_PERIOD = "year";
const LEVEL_SENIORITIES: Record<DirectoryLevel, readonly Seniority[]> = {
  junior: ["intern", "junior"],
  mid: ["mid"],
  senior: ["senior"],
  lead: ["lead"],
};

export type DirectorySort = (typeof DIRECTORY_SORTS)[number];
export type DirectoryLevel = (typeof DIRECTORY_LEVELS)[number];

export type DirectoryJob = {
  jobId: string;
  title: string;
  locationText: string | null;
  applyUrl: string | null;
  workMode: DatabaseWorkMode;
  locationScope: LocationScope;
  jobLocationKeys: readonly string[];
  seniority: Seniority;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryPeriod: string | null;
  firstSeenAt: string;
  skills: readonly string[];
};

export type DirectoryEmployer = {
  employerId: string;
  name: string;
  websiteUrl: string | null;
  lastCheckedAt: string | null;
  sector: EmployerSector | null;
  sizeBand: CompanySizeBand;
  sponsorRegister: SponsorRegisterCheck | null;
  jobs: readonly DirectoryJob[];
};

export type DirectoryQuery = {
  role: string | null;
  location: string | null;
  remote: boolean;
  hybrid: boolean;
  showsPay: boolean;
  level: DirectoryLevel | null;
  skill: string | null;
  sector: EmployerSector | null;
  size: KnownSizeBand | null;
  sponsor: boolean;
  sort: DirectorySort;
  page: number;
};

export type RoleSummary = {
  roleCount: number;
  remoteCount: number;
  hybridCount: number;
  inOfficeCount: number;
  payCount: number;
  topYearlyPay: number | null;
  newestRoleAt: string | null;
  topSkills: string[];
};

export type DirectoryRow = {
  employerId: string;
  name: string;
  websiteUrl: string | null;
  lastCheckedAt: string | null;
  sector: EmployerSector | null;
  sizeBand: CompanySizeBand;
  sponsorRegister: SponsorRegisterCheck | null;
  totalRoleCount: number;
  summary: RoleSummary;
};

export type DirectoryPage = {
  rows: DirectoryRow[];
  page: number;
  pageCount: number;
  matchCount: number;
  employerCount: number;
  filtered: boolean;
  rolesFiltered: boolean;
};

export type DirectoryPlace = { key: string; name: string };

export const DEFAULT_DIRECTORY_QUERY: DirectoryQuery = {
  role: null,
  location: null,
  remote: false,
  hybrid: false,
  showsPay: false,
  level: null,
  skill: null,
  sector: null,
  size: null,
  sponsor: false,
  sort: "name",
  page: 1,
};

const textCollator = new Intl.Collator("en-GB", { sensitivity: "base" });

export function hasRoleFilter(query: DirectoryQuery): boolean {
  return (
    query.role !== null ||
    query.location !== null ||
    query.remote ||
    query.hybrid ||
    query.showsPay ||
    query.level !== null ||
    query.skill !== null
  );
}

export function hasEmployerFilter(query: DirectoryQuery): boolean {
  return query.sector !== null || query.size !== null || query.sponsor;
}

function matchesEmployer(
  employer: DirectoryEmployer,
  query: DirectoryQuery,
): boolean {
  if (query.sector && employer.sector !== query.sector) return false;
  if (query.size && employer.sizeBand !== query.size) return false;
  return !query.sponsor || employer.sponsorRegister?.listed === true;
}

function isRemoteRole(job: DirectoryJob): boolean {
  return isRemoteFriendly(job.locationScope, toApiWorkMode(job.workMode));
}

function hasPublishedPay(job: DirectoryJob): boolean {
  return job.salaryMin !== null || job.salaryMax !== null;
}

function comparableYearlyPay(job: DirectoryJob): number | null {
  if (job.salaryCurrency !== COMPARABLE_PAY_CURRENCY) return null;
  if (job.salaryPeriod !== COMPARABLE_PAY_PERIOD) return null;
  return job.salaryMax ?? job.salaryMin;
}

function matchesWorkMode(job: DirectoryJob, query: DirectoryQuery): boolean {
  if (!query.remote && !query.hybrid) return true;
  if (query.remote && isRemoteRole(job)) return true;
  return query.hybrid && job.workMode === "hybrid";
}

function matchesSkill(job: DirectoryJob, skill: string): boolean {
  for (const jobSkill of job.skills) {
    if (textCollator.compare(jobSkill, skill) === 0) return true;
  }
  return false;
}

function matchesRole(job: DirectoryJob, query: DirectoryQuery): boolean {
  if (query.role && matchRoleTitle(query.role, job.title).kind === "none") {
    return false;
  }
  if (
    query.location &&
    !isRemoteRole(job) &&
    !job.jobLocationKeys.includes(query.location)
  ) {
    return false;
  }
  if (!matchesWorkMode(job, query)) return false;
  if (query.showsPay && !hasPublishedPay(job)) return false;
  if (query.level && !LEVEL_SENIORITIES[query.level].includes(job.seniority)) {
    return false;
  }
  return query.skill === null || matchesSkill(job, query.skill);
}

function topSkills(jobs: readonly DirectoryJob[]): string[] {
  const counts = new Map<string, number>();
  for (const job of jobs) {
    for (const skill of job.skills)
      counts.set(skill, (counts.get(skill) ?? 0) + 1);
  }
  const ranked = [...counts.entries()].sort(
    ([a, aCount], [b, bCount]) => bCount - aCount || textCollator.compare(a, b),
  );
  const skills: string[] = [];
  for (const [skill] of ranked.slice(0, TOP_SKILL_COUNT)) skills.push(skill);
  return skills;
}

function maxOrNull(current: number | null, value: number | null) {
  if (value === null) return current;
  return current === null ? value : Math.max(current, value);
}

function newestOrNull(current: string | null, value: string) {
  return current === null || value > current ? value : current;
}

export function summariseRoles(jobs: readonly DirectoryJob[]): RoleSummary {
  const summary: RoleSummary = {
    roleCount: jobs.length,
    remoteCount: 0,
    hybridCount: 0,
    inOfficeCount: 0,
    payCount: 0,
    topYearlyPay: null,
    newestRoleAt: null,
    topSkills: topSkills(jobs),
  };
  for (const job of jobs) {
    if (isRemoteRole(job)) summary.remoteCount += 1;
    else if (job.workMode === "hybrid") summary.hybridCount += 1;
    else if (job.workMode === "in_office") summary.inOfficeCount += 1;
    if (hasPublishedPay(job)) summary.payCount += 1;
    summary.topYearlyPay = maxOrNull(
      summary.topYearlyPay,
      comparableYearlyPay(job),
    );
    summary.newestRoleAt = newestOrNull(summary.newestRoleAt, job.firstSeenAt);
  }
  return summary;
}

function compareNullableDescending<Value extends number | string>(
  a: Value | null,
  b: Value | null,
): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a > b ? -1 : 1;
}

const SORT_KEYS: Record<
  Exclude<DirectorySort, "name">,
  (row: DirectoryRow) => number | string | null
> = {
  roles: (row) => row.summary.roleCount,
  recent: (row) => row.summary.newestRoleAt,
  pay: (row) => row.summary.topYearlyPay,
  remote: (row) => row.summary.remoteCount,
  size: (row) => SIZE_BAND_RANK[row.sizeBand],
};

function sortRows(rows: DirectoryRow[], sort: DirectorySort): DirectoryRow[] {
  const byName = sortEmployersByName(rows);
  if (sort === "name") return byName;
  const key = SORT_KEYS[sort];
  return byName.sort((a, b) => compareNullableDescending(key(a), key(b)));
}

function toRow(
  employer: DirectoryEmployer,
  jobs: readonly DirectoryJob[],
): DirectoryRow {
  return {
    employerId: employer.employerId,
    name: employer.name,
    websiteUrl: employer.websiteUrl,
    lastCheckedAt: employer.lastCheckedAt,
    sector: employer.sector,
    sizeBand: employer.sizeBand,
    sponsorRegister: employer.sponsorRegister,
    totalRoleCount: employer.jobs.length,
    summary: summariseRoles(jobs),
  };
}

function matchingRows(
  employers: readonly DirectoryEmployer[],
  query: DirectoryQuery,
): DirectoryRow[] {
  const filtered = hasRoleFilter(query);
  const rows: DirectoryRow[] = [];
  for (const employer of employers) {
    if (!matchesEmployer(employer, query)) continue;
    const jobs = employer.jobs.filter((job) => matchesRole(job, query));
    if (filtered && jobs.length === 0) continue;
    rows.push(toRow(employer, jobs));
  }
  return rows;
}

export function browseEmployers(
  employers: readonly DirectoryEmployer[],
  query: DirectoryQuery,
): DirectoryPage {
  const rows = sortRows(matchingRows(employers, query), query.sort);
  const pageCount = pageCountFor(rows.length);
  const page = Math.min(query.page, pageCount);
  return {
    rows: pageSlice(rows, page),
    page,
    pageCount,
    matchCount: rows.length,
    employerCount: employers.length,
    filtered: hasRoleFilter(query) || hasEmployerFilter(query),
    rolesFiltered: hasRoleFilter(query),
  };
}

function pageCountFor(itemCount: number): number {
  return Math.max(Math.ceil(itemCount / DIRECTORY_PAGE_SIZE), 1);
}

function pageSlice<Item>(items: readonly Item[], page: number): Item[] {
  const start = (page - 1) * DIRECTORY_PAGE_SIZE;
  return items.slice(start, start + DIRECTORY_PAGE_SIZE);
}

function compareNewestRole(a: DirectoryJob, b: DirectoryJob): number {
  return (
    compareNullableDescending(a.firstSeenAt, b.firstSeenAt) ||
    textCollator.compare(a.title, b.title) ||
    a.jobId.localeCompare(b.jobId)
  );
}

export function pageEmployerJobs(
  jobs: readonly DirectoryJob[],
  requestedPage: number,
): { jobs: DirectoryJob[]; page: number; pageCount: number } {
  const pageCount = pageCountFor(jobs.length);
  const page = Math.min(requestedPage, pageCount);
  const sorted = [...jobs].sort(compareNewestRole);
  return { jobs: pageSlice(sorted, page), page, pageCount };
}

export function directoryOptions(employers: readonly DirectoryEmployer[]): {
  locations: DirectoryPlace[];
  skills: string[];
  hasSponsors: boolean;
} {
  const placeKeys = new Set<string>();
  const skills = new Set<string>();
  let hasSponsors = false;
  for (const employer of employers) {
    if (employer.sponsorRegister?.listed) hasSponsors = true;
    for (const job of employer.jobs) {
      for (const key of job.jobLocationKeys) placeKeys.add(key);
      for (const skill of job.skills) skills.add(skill);
    }
  }
  const locations: DirectoryPlace[] = [];
  for (const key of placeKeys) {
    const place = findGazetteerPlace(key);
    if (place) locations.push({ key, name: place.name });
  }
  locations.sort((a, b) => textCollator.compare(a.name, b.name));
  return {
    locations,
    skills: [...skills].sort(textCollator.compare),
    hasSponsors,
  };
}
