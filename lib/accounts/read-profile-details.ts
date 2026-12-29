import { asc, eq } from "drizzle-orm";
import {
  profileExperiences,
  profileProjects,
  profiles,
} from "@/db/profile-schema";
import type { Database, Transaction } from "@/db/types";

const PROFILE_DETAIL_COLUMNS = {
  summary: profiles.summary,
  version: profiles.version,
  onboardedAt: profiles.onboardedAt,
  targetRoles: profiles.targetRoles,
  minimumPay: profiles.minimumPay,
  payCurrency: profiles.payCurrency,
  payPeriod: profiles.payPeriod,
  homeTownKey: profiles.homeTownKey,
  maxDistanceMiles: profiles.maxDistanceMiles,
  willingToRelocate: profiles.willingToRelocate,
  workModes: profiles.workModes,
  extraSkills: profiles.extraSkills,
  desiredSectors: profiles.desiredSectors,
  unwantedSectors: profiles.unwantedSectors,
  companyValues: profiles.companyValues,
  companySizes: profiles.companySizes,
  needsVisaSponsorship: profiles.needsVisaSponsorship,
  employmentTypes: profiles.employmentTypes,
};

const EXPERIENCE_COLUMNS = {
  title: profileExperiences.title,
  company: profileExperiences.company,
  description: profileExperiences.description,
  startMonth: profileExperiences.startMonth,
  endMonth: profileExperiences.endMonth,
  skills: profileExperiences.skills,
};

const PROJECT_COLUMNS = {
  name: profileProjects.name,
  description: profileProjects.description,
  skills: profileProjects.skills,
};

type Reader = Database | Transaction;

async function readProfileRow(reader: Reader, userId: string, lock: boolean) {
  const query = reader
    .select(PROFILE_DETAIL_COLUMNS)
    .from(profiles)
    .where(eq(profiles.userId, userId));
  const [row] = lock ? await query.for("update") : await query;
  return row;
}

export type StoredProfileRow = NonNullable<
  Awaited<ReturnType<typeof readProfileRow>>
>;

export type StoredProfileDetails = {
  profile: StoredProfileRow;
  experiences: {
    title: string;
    company: string | null;
    description: string;
    startMonth: string;
    endMonth: string | null;
    skills: string[];
  }[];
  projects: { name: string; description: string; skills: string[] }[];
};

export async function readProfileDetails(
  reader: Reader,
  userId: string,
  { lock = false }: { lock?: boolean } = {},
): Promise<StoredProfileDetails | null> {
  const profile = await readProfileRow(reader, userId, lock);
  if (!profile) return null;
  const experiences = await reader
    .select(EXPERIENCE_COLUMNS)
    .from(profileExperiences)
    .where(eq(profileExperiences.userId, userId))
    .orderBy(asc(profileExperiences.position));
  const projects = await reader
    .select(PROJECT_COLUMNS)
    .from(profileProjects)
    .where(eq(profileProjects.userId, userId))
    .orderBy(asc(profileProjects.position));
  return { profile, experiences, projects };
}
