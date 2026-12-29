import { inArray } from "drizzle-orm";
import { jobInsights } from "@/db/job-insight-schema";
import type { Transaction } from "@/db/types";
import type { JobInsightsForScoring } from "@/lib/domain/scoring/rules-v3-types";

export async function readJobInsights(
  tx: Transaction,
  jobIds: readonly string[],
): Promise<Map<string, JobInsightsForScoring>> {
  const insights = new Map<string, JobInsightsForScoring>();
  if (jobIds.length === 0) return insights;
  const rows = await tx
    .select({
      jobId: jobInsights.jobId,
      requiredSkills: jobInsights.requiredSkills,
      niceToHaveSkills: jobInsights.niceToHaveSkills,
      minYearsRequired: jobInsights.minYearsRequired,
      seniorityHint: jobInsights.seniorityHint,
      companyValues: jobInsights.companyValues,
      benefits: jobInsights.benefits,
    })
    .from(jobInsights)
    .where(inArray(jobInsights.jobId, [...jobIds]));
  for (const { jobId, companyValues, benefits, ...insight } of rows) {
    insights.set(jobId, {
      ...insight,
      companyValues: companyValues ?? [],
      benefits: benefits ?? [],
    });
  }
  return insights;
}
