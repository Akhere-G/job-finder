import { defineRelations } from "drizzle-orm";
import { employers, employerBoards } from "./employer-schema";
import { jobs } from "./job-schema";
import { accounts, sessions, users, verifications } from "./auth-schema";
import { userActivityDays } from "./activity-schema";
import { applications } from "./application-schema";
import {
  profileExperiences,
  profileProjects,
  profiles,
} from "./profile-schema";
import { dailyMatches, matchRuns } from "./daily-match-schema";
import { jobInsights } from "./job-insight-schema";
import { savedSearches } from "./saved-search-schema";
import {
  notificationDeliveries,
  notificationJobs,
  notifications,
} from "./notification-schema";
import { jobMatches, searchRuns } from "./search-run-schema";

export const relations = defineRelations(
  {
    employers,
    employerBoards: employerBoards,
    jobs,
    users,
    profiles,
    savedSearches,
  },
  (r) => ({
    employers: {
      employerBoards: r.many.employerBoards({
        from: r.employers.id,
        to: r.employerBoards.employerId,
      }),
    },
    employerBoards: {
      employer: r.one.employers({
        from: r.employerBoards.employerId,
        to: r.employers.id,
        optional: false,
      }),
      jobs: r.many.jobs({
        from: r.employerBoards.id,
        to: r.jobs.boardId,
      }),
    },
    jobs: {
      board: r.one.employerBoards({
        from: r.jobs.boardId,
        to: r.employerBoards.id,
        optional: false,
      }),
    },
  }),
);

export { employers, employerBoards, jobs };
export { accounts, sessions, users, verifications };
export { userActivityDays };
export { applications, profiles, savedSearches };
export { profileExperiences, profileProjects };
export { dailyMatches, jobInsights, matchRuns };
export { jobMatches, searchRuns };
export { notificationDeliveries, notificationJobs, notifications };
export * from "./enums";
