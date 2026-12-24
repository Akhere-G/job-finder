import * as z from "zod";

const MAX_MODEL_ROLES = 10;
const MAX_MODEL_SKILLS = 30;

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
});

export type CvExtraction = z.infer<typeof cvExtractionSchema>;

export const CV_TOOL_INPUT_SCHEMA: Record<string, unknown> = Object.fromEntries(
  Object.entries(z.toJSONSchema(cvExtractionSchema)).filter(
    ([key]) => key !== "$schema",
  ),
);
