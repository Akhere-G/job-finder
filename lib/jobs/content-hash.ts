import { createHash } from "node:crypto";
import type { NormalisedJob } from "@/lib/ats/job-schema";

export function computeContentHash(job: NormalisedJob): string {
  const meaningfulContent = [
    job.title,
    job.locationText,
    job.description,
    job.salaryMin,
    job.salaryMax,
    job.salaryCurrency,
    job.salaryPeriod,
  ];
  return createHash("sha256")
    .update(JSON.stringify(meaningfulContent))
    .digest("hex");
}
