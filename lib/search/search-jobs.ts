import { db } from "@/db/client";
import { toDatabaseWorkMode } from "@/lib/domain/work-mode";
import type { SearchCriteria } from "./criteria";

export async function searchJobs(criteria: SearchCriteria) {
  const workMode = toDatabaseWorkMode(criteria.workMode);

  return db.query.jobs.findMany({
    where: {
      closedAt: { isNull: true },
      locationScope: { ne: "non_uk" },
      ...(workMode !== "unspecified" && {
        workMode: { in: [workMode, "unspecified"] },
      }),
    },
  });
}
