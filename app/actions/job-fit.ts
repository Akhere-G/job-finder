import { db } from "@/db/client";
import { getUser } from "@/lib/auth/session";
import { loadJobFitDetails } from "@/lib/jobs/job-fit";

export async function loadJobFitDetailsAction(jobId: string) {
  const user = await getUser();
  return loadJobFitDetails(db, {
    userId: user?.id ?? null,
    jobId,
    now: new Date(),
  });
}
