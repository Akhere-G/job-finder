import { asc, eq } from "drizzle-orm";
import {
  profileExperiences,
  profileProjects,
  profiles,
} from "../../../db/profile-schema";
import { testDb } from "./index";

export const PROFILE_DETAILS = {
  summary: "Frontend engineer building checkout pages",
  targetRoles: ["Frontend Engineer", "UI Engineer"],
  minimumPay: { amount: 50000, period: "year" },
  homeTownKey: "reading",
  maxDistanceMiles: 50,
  willingToRelocate: false,
  workModes: ["remote", "hybrid"],
  experiences: [
    {
      title: "Frontend Engineer",
      company: "Ocado Technology",
      description: "Checkout pages in React.",
      startMonth: "2023-03",
      endMonth: null,
      skills: ["React", "TypeScript"],
    },
    {
      title: "Junior Web Developer",
      company: null,
      description: "Client websites.",
      startMonth: "2021-01",
      endMonth: "2021-12",
      skills: ["JavaScript"],
    },
  ],
  projects: [
    {
      name: "Budget tracker",
      description: "A Next.js app.",
      skills: ["Next.js"],
    },
  ],
  extraSkills: ["AWS Cloud Practitioner"],
};

export const NO_PREFERENCES_RESPONSE = {
  desiredSectors: [],
  unwantedSectors: [],
  companyValues: [],
  companySizes: [],
  needsVisaSponsorship: false,
  employmentTypes: [],
};

export const PROFILE_DETAILS_RESPONSE = {
  ...PROFILE_DETAILS,
  ...NO_PREFERENCES_RESPONSE,
  minimumPay: { amount: 50000, currency: "GBP", period: "year" },
  homeTown: { key: "reading", name: "Reading", county: "Berkshire" },
  experience: {
    totalMonths: 58,
    totalYears: 4,
    band: "mid",
    roleYears: [
      { role: "Frontend Engineer", years: 4 },
      { role: "UI Engineer", years: 4 },
    ],
  },
};

function firstOfMonth(month: string | null): string | null {
  return month === null ? null : `${month}-01`;
}

export async function seedProfileDetails(
  userId: string,
  { version, onboardedAt }: { version: number; onboardedAt: Date | null },
) {
  await testDb.insert(profiles).values({
    userId,
    summary: PROFILE_DETAILS.summary,
    yearsExperience: PROFILE_DETAILS_RESPONSE.experience.totalYears,
    version,
    onboardedAt,
    targetRoles: PROFILE_DETAILS.targetRoles,
    minimumPay: PROFILE_DETAILS.minimumPay.amount,
    payCurrency: "GBP",
    payPeriod: "year",
    homeTownKey: PROFILE_DETAILS.homeTownKey,
    maxDistanceMiles: PROFILE_DETAILS.maxDistanceMiles,
    workModes: ["remote", "hybrid"],
    extraSkills: PROFILE_DETAILS.extraSkills,
  });
  let position = 0;
  for (const experience of PROFILE_DETAILS.experiences) {
    await testDb.insert(profileExperiences).values({
      userId,
      title: experience.title,
      company: experience.company,
      description: experience.description,
      startMonth: `${experience.startMonth}-01`,
      endMonth: firstOfMonth(experience.endMonth),
      isCurrent: experience.endMonth === null,
      skills: experience.skills,
      position,
    });
    position += 1;
  }
  position = 0;
  for (const project of PROFILE_DETAILS.projects) {
    await testDb
      .insert(profileProjects)
      .values({ userId, ...project, position });
    position += 1;
  }
}

export async function experiencesOf(userId: string) {
  return testDb
    .select()
    .from(profileExperiences)
    .where(eq(profileExperiences.userId, userId))
    .orderBy(asc(profileExperiences.position));
}

export async function projectsOf(userId: string) {
  return testDb
    .select()
    .from(profileProjects)
    .where(eq(profileProjects.userId, userId))
    .orderBy(asc(profileProjects.position));
}

export async function profilesOf(userId: string) {
  return testDb.select().from(profiles).where(eq(profiles.userId, userId));
}
