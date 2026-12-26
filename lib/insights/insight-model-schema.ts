import * as z from "zod";

const MAX_MODEL_SKILLS = 30;
const MAX_MODEL_REQUIREMENTS = 12;
const MAX_MODEL_SECTION_ITEMS = 12;
const sectionSchema = z.array(z.string()).max(MAX_MODEL_SECTION_ITEMS);
const SENIORITY_HINTS = ["intern", "junior", "mid", "senior", "lead"] as const;

export const insightModelSchema = z.strictObject({
  requiredSkills: z.array(z.string()).max(MAX_MODEL_SKILLS),
  niceToHaveSkills: z.array(z.string()).max(MAX_MODEL_SKILLS),
  requirements: z.array(z.string()).max(MAX_MODEL_REQUIREMENTS),
  minYearsRequired: z.number().nullable(),
  seniorityHint: z.enum(SENIORITY_HINTS).nullable(),
  responsibilities: sectionSchema,
  benefits: sectionSchema,
  applicationProcess: sectionSchema,
  values: sectionSchema,
});

export type InsightModelOutput = z.infer<typeof insightModelSchema>;

export const INSIGHT_TOOL_INPUT_SCHEMA: Record<string, unknown> =
  Object.fromEntries(
    Object.entries(z.toJSONSchema(insightModelSchema)).filter(
      ([key]) => key !== "$schema",
    ),
  );
