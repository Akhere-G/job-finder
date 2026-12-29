import * as z from "zod";
import { readApiFailure, requestJson } from "@/lib/api/request-json";
import type { FieldDetail } from "@/lib/api/respond";
import { COMPANY_VALUE_KEYS } from "@/lib/domain/company-value-preferences";
import {
  EMPLOYER_SECTORS,
  KNOWN_SIZE_BANDS,
} from "@/lib/domain/employer-profile";
import { KNOWN_EMPLOYMENT_TYPES } from "@/lib/domain/employment-type";

const PROFILE_PATH = "/api/profile";
const PROFILE_NOT_FOUND = "PROFILE_NOT_FOUND";
const PROFILE_VERSION_CONFLICT = "PROFILE_VERSION_CONFLICT";
const INVALID_FIELD = "INVALID_FIELD";

const skillsSchema = z.array(z.string());

const storedProfileSchema = z.object({
  summary: z.string().nullable(),
  targetRoles: z.array(z.string()),
  minimumPay: z
    .object({ amount: z.number(), period: z.enum(["year", "day"]) })
    .nullable(),
  homeTown: z
    .object({ key: z.string(), name: z.string(), county: z.string() })
    .nullable(),
  maxDistanceMiles: z.number().nullable(),
  willingToRelocate: z.boolean(),
  workModes: z.array(z.enum(["remote", "hybrid", "in-office"])),
  experiences: z.array(
    z.object({
      title: z.string(),
      company: z.string().nullable(),
      description: z.string(),
      startMonth: z.string(),
      endMonth: z.string().nullable(),
      skills: skillsSchema,
    }),
  ),
  projects: z.array(
    z.object({
      name: z.string(),
      description: z.string(),
      skills: skillsSchema,
    }),
  ),
  extraSkills: skillsSchema,
  desiredSectors: z.array(z.enum(EMPLOYER_SECTORS)).default([]),
  unwantedSectors: z.array(z.enum(EMPLOYER_SECTORS)).default([]),
  companyValues: z.array(z.enum(COMPANY_VALUE_KEYS)).default([]),
  companySizes: z.array(z.enum(KNOWN_SIZE_BANDS)).default([]),
  needsVisaSponsorship: z.boolean().default(false),
  employmentTypes: z.array(z.enum(KNOWN_EMPLOYMENT_TYPES)).default([]),
  version: z.number(),
});

const profileResponseSchema = z.object({
  data: z.object({ profile: storedProfileSchema }),
});

export type StoredProfile = z.output<
  typeof profileResponseSchema
>["data"]["profile"];

export type LoadOutcome =
  | { kind: "loaded"; profile: StoredProfile }
  | { kind: "missing" }
  | { kind: "unavailable" };

export type SaveOutcome =
  | { kind: "saved"; profile: StoredProfile }
  | { kind: "conflict" }
  | { kind: "rejected"; details: FieldDetail[] }
  | { kind: "unavailable" };

export async function loadProfile(): Promise<LoadOutcome> {
  const response = await requestJson(PROFILE_PATH);
  if (!response) return { kind: "unavailable" };

  const loaded = profileResponseSchema.safeParse(response.json);
  if (response.ok && loaded.success) {
    return { kind: "loaded", profile: loaded.data.data.profile };
  }
  const failure = readApiFailure(response.json);
  return failure?.code === PROFILE_NOT_FOUND
    ? { kind: "missing" }
    : { kind: "unavailable" };
}

export async function saveProfile(body: unknown): Promise<SaveOutcome> {
  const response = await requestJson(PROFILE_PATH, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response) return { kind: "unavailable" };

  const saved = profileResponseSchema.safeParse(response.json);
  if (response.ok && saved.success) {
    return { kind: "saved", profile: saved.data.data.profile };
  }
  const failure = readApiFailure(response.json);
  if (failure?.code === PROFILE_VERSION_CONFLICT) return { kind: "conflict" };
  if (failure?.code === INVALID_FIELD) {
    return { kind: "rejected", details: failure.details };
  }
  return { kind: "unavailable" };
}
