import { asc, eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import {
  profileExperiences,
  profileProjects,
  profiles,
  users,
  type relations,
} from "@/db/schema";
import { toMatchPreferences } from "@/lib/accounts/match-preferences";
import type { ScoringProfile } from "@/lib/domain/scoring/rules-v3";

type Database = NodePgDatabase<typeof relations>;

export type MatchProfile = {
  userId: string;
  version: number;
  summary: string | null;
  owner: { name: string; email: string };
  experiences: { title: string; description: string; skills: string[] }[];
  projects: { name: string; description: string; skills: string[] }[];
  scoring: ScoringProfile;
};

export async function readMatchProfile(
  db: Database,
  userId: string,
): Promise<MatchProfile | null> {
  const [profile] = await db
    .select({
      version: profiles.version,
      summary: profiles.summary,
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
      name: users.name,
      email: users.email,
    })
    .from(profiles)
    .innerJoin(users, eq(users.id, profiles.userId))
    .where(eq(profiles.userId, userId));
  if (!profile) return null;

  const experiences = await db
    .select({
      title: profileExperiences.title,
      description: profileExperiences.description,
      startMonth: profileExperiences.startMonth,
      endMonth: profileExperiences.endMonth,
      isCurrent: profileExperiences.isCurrent,
      skills: profileExperiences.skills,
    })
    .from(profileExperiences)
    .where(eq(profileExperiences.userId, userId))
    .orderBy(asc(profileExperiences.position));
  const projects = await db
    .select({
      name: profileProjects.name,
      description: profileProjects.description,
      skills: profileProjects.skills,
    })
    .from(profileProjects)
    .where(eq(profileProjects.userId, userId))
    .orderBy(asc(profileProjects.position));

  return {
    userId,
    version: profile.version,
    summary: profile.summary,
    owner: { name: profile.name, email: profile.email },
    experiences,
    projects,
    scoring: {
      targetRoles: profile.targetRoles,
      minimumPay: profile.minimumPay,
      payCurrency: profile.payCurrency,
      payPeriod: profile.payPeriod,
      homeTownKey: profile.homeTownKey,
      maxDistanceMiles: profile.maxDistanceMiles,
      willingToRelocate: profile.willingToRelocate,
      workModes: profile.workModes,
      experiences,
      projects,
      extraSkills: profile.extraSkills,
      ...toMatchPreferences(profile),
    },
  };
}
