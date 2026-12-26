import * as z from "zod";

const MAX_MODEL_SKILLS = 30;
const MAX_MODEL_LINES = 40;
const linesSchema = z.array(z.string()).max(MAX_MODEL_LINES);
const SENIORITY_HINTS = ["intern", "junior", "mid", "senior", "lead"] as const;

export const insightModelSchema = z.strictObject({
  requiredSkills: z.array(z.string()).max(MAX_MODEL_SKILLS),
  niceToHaveSkills: z.array(z.string()).max(MAX_MODEL_SKILLS),
  requirements: linesSchema,
  minYearsRequired: z.number().nullable(),
  seniorityHint: z.enum(SENIORITY_HINTS).nullable(),
  responsibilities: linesSchema,
  benefits: linesSchema,
  applicationProcess: linesSchema,
  values: linesSchema,
});

export type InsightModelOutput = z.infer<typeof insightModelSchema>;

export const INSIGHT_TOOL_INPUT_SCHEMA: Record<string, unknown> =
  Object.fromEntries(
    Object.entries(z.toJSONSchema(insightModelSchema)).filter(
      ([key]) => key !== "$schema",
    ),
  );
