import * as z from "zod";

const MAX_MODEL_ROLES = 10;
const MAX_MODEL_SKILLS = 30;
const MAX_MODEL_EXPERIENCES = 20;
const MAX_MODEL_PROJECTS = 10;
const MAX_MODEL_ENTRY_SKILLS = 30;

const modelExperienceSchema = z.strictObject({
  title: z.string(),
  company: z.string().nullable(),
  startMonth: z.string().nullable(),
  endMonth: z.string().nullable(),
  isCurrent: z.boolean(),
  description: z.string().nullable(),
  skills: z.array(z.string()).max(MAX_MODEL_ENTRY_SKILLS),
});

const modelProjectSchema = z.strictObject({
  name: z.string(),
  description: z.string().nullable(),
  skills: z.array(z.string()).max(MAX_MODEL_ENTRY_SKILLS),
});

export const cvExtractionSchema = z.strictObject({
  roles: z
    .array(
      z.strictObject({
        title: z.string(),
        yearsExperience: z.number().nullable(),
      }),
    )
    .max(MAX_MODEL_ROLES),
  skills: z.array(z.string()).max(MAX_MODEL_SKILLS),
  locationHint: z.string().nullable(),
  workModeHint: z.enum(["remote", "hybrid", "in-office"]).nullable(),
  experiences: z
    .array(modelExperienceSchema)
    .max(MAX_MODEL_EXPERIENCES)
    .default([]),
  projects: z.array(modelProjectSchema).max(MAX_MODEL_PROJECTS).default([]),
});

export type CvExtraction = z.infer<typeof cvExtractionSchema>;

export const CV_TOOL_INPUT_SCHEMA: Record<string, unknown> = Object.fromEntries(
  Object.entries(z.toJSONSchema(cvExtractionSchema)).filter(
    ([key]) => key !== "$schema",
  ),
);
