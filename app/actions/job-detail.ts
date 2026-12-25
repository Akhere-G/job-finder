import { db } from "@/db/client";
import { loadJobDetail } from "@/lib/jobs/job-detail";

export async function loadJobDetailAction(jobId: string) {
  return loadJobDetail(db, jobId);
}
