import * as z from "zod";
import { findGazetteerPlace } from "@/lib/domain/distance";
import {
  DEFAULT_DIRECTORY_QUERY,
  DIRECTORY_LEVELS,
  DIRECTORY_SORTS,
  type DirectoryQuery,
} from "@/lib/domain/employer-browse";
import {
  EMPLOYER_SECTORS,
  KNOWN_SIZE_BANDS,
} from "@/lib/domain/employer-profile";
import { MAX_ROLE_LENGTH, MAX_SKILL_LENGTH } from "./criteria";

export const EMPLOYERS_PATH = "/employers";

const FLAG_ON = "1";
const MAX_PAGE_DIGITS = 4;
const PAGE_PATTERN = new RegExp(`^\\d{1,${MAX_PAGE_DIGITS}}$`);

const PARAMS = {
  role: "role",
  location: "location",
  remote: "remote",
  hybrid: "hybrid",
  showsPay: "pay",
  level: "level",
  skill: "skill",
  sector: "sector",
  size: "size",
  sponsor: "sponsor",
  sort: "sort",
  page: "page",
} as const;

type QueryParams = Record<string, string | string[] | undefined>;

function firstValue(params: QueryParams, key: string): string | undefined {
  const value = params[key];
  return Array.isArray(value) ? value[0] : value;
}

function readText(value: string | undefined, maxLength: number) {
  const trimmed = value?.trim() ?? "";
  if (trimmed === "" || trimmed.length > maxLength) return null;
  return trimmed;
}

function readLocation(value: string | undefined) {
  if (!value || !findGazetteerPlace(value)) return null;
  return value;
}

function readPage(value: string | undefined) {
  if (!value || !PAGE_PATTERN.test(value)) return DEFAULT_DIRECTORY_QUERY.page;
  const page = Number(value);
  return page < 1 ? DEFAULT_DIRECTORY_QUERY.page : page;
}

function readEnum<const Values extends readonly [string, ...string[]]>(
  values: Values,
  value: string | undefined,
): Values[number] | null {
  const parsed = z.enum(values).safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function readPageParam(params: QueryParams): number {
  return readPage(firstValue(params, PARAMS.page));
}

export function employerHref(employerId: string, page = 1): string {
  const path = `${EMPLOYERS_PATH}/${encodeURIComponent(employerId)}`;
  if (page <= DEFAULT_DIRECTORY_QUERY.page) return path;
  return `${path}?${new URLSearchParams([[PARAMS.page, String(page)]])}`;
}

export function readDirectoryQuery(params: QueryParams): DirectoryQuery {
  const read = (key: keyof typeof PARAMS) => firstValue(params, PARAMS[key]);
  return {
    role: readText(read("role"), MAX_ROLE_LENGTH),
    location: readLocation(read("location")),
    remote: read("remote") === FLAG_ON,
    hybrid: read("hybrid") === FLAG_ON,
    showsPay: read("showsPay") === FLAG_ON,
    level: readEnum(DIRECTORY_LEVELS, read("level")),
    skill: readText(read("skill"), MAX_SKILL_LENGTH),
    sector: readEnum(EMPLOYER_SECTORS, read("sector")),
    size: readEnum(KNOWN_SIZE_BANDS, read("size")),
    sponsor: read("sponsor") === FLAG_ON,
    sort:
      readEnum(DIRECTORY_SORTS, read("sort")) ?? DEFAULT_DIRECTORY_QUERY.sort,
    page: readPage(read("page")),
  };
}

export function directoryParams(query: DirectoryQuery): [string, string][] {
  const params: [string, string][] = [];
  if (query.role) params.push([PARAMS.role, query.role]);
  if (query.location) params.push([PARAMS.location, query.location]);
  if (query.remote) params.push([PARAMS.remote, FLAG_ON]);
  if (query.hybrid) params.push([PARAMS.hybrid, FLAG_ON]);
  if (query.showsPay) params.push([PARAMS.showsPay, FLAG_ON]);
  if (query.level) params.push([PARAMS.level, query.level]);
  if (query.skill) params.push([PARAMS.skill, query.skill]);
  if (query.sector) params.push([PARAMS.sector, query.sector]);
  if (query.size) params.push([PARAMS.size, query.size]);
  if (query.sponsor) params.push([PARAMS.sponsor, FLAG_ON]);
  if (query.sort !== DEFAULT_DIRECTORY_QUERY.sort) {
    params.push([PARAMS.sort, query.sort]);
  }
  if (query.page > DEFAULT_DIRECTORY_QUERY.page) {
    params.push([PARAMS.page, String(query.page)]);
  }
  return params;
}

export function directoryHref(query: DirectoryQuery): string {
  const search = new URLSearchParams(directoryParams(query)).toString();
  return search ? `${EMPLOYERS_PATH}?${search}` : EMPLOYERS_PATH;
}

export function activeFilterCount(query: DirectoryQuery): number {
  const filters = [
    query.role !== null,
    query.location !== null,
    query.remote,
    query.hybrid,
    query.showsPay,
    query.level !== null,
    query.skill !== null,
    query.sector !== null,
    query.size !== null,
    query.sponsor,
  ];
  let count = 0;
  for (const on of filters) if (on) count += 1;
  return count;
}

export const DIRECTORY_PARAM_NAMES = PARAMS;
