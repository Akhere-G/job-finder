import { sql } from "drizzle-orm";
import type { Database } from "@/db/types";
import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
} from "@/lib/domain/application-transitions";

const EARLY_RETURN_WINDOW_DAYS = 7;
const MINIMUM_ACTIVE_DAYS = 2;
const WEEKS_OF_RUNS = 8;
const SEVERAL_ACTIVE_SEARCHES = 2;
type SavedSearchStatus = "active" | "paused" | "archived";
type SearchCount = { searches: number; users: number };

export type BetaMetrics = {
  signUps: number;
  onboardingCompletions: number;
  activeOnTwoDaysWithinSevenDaysOfSignUp: number;
  savedSearches: Record<SavedSearchStatus, SearchCount>;
  usersWithSeveralActiveSearches: number;
  runsPerWeek: { weekStart: string; runs: number; searches: number }[];
  applicationsByStatus: Record<ApplicationStatus, number>;
};

async function countRows(db: Database, query: ReturnType<typeof sql>) {
  const result = await db.execute<{ total: number }>(query);
  return result.rows[0]?.total ?? 0;
}

function countSignUps(db: Database): Promise<number> {
  return countRows(db, sql`SELECT count(*)::int AS total FROM users`);
}

function countOnboardingCompletions(db: Database): Promise<number> {
  return countRows(
    db,
    sql`SELECT count(*)::int AS total FROM profiles WHERE onboarded_at IS NOT NULL`,
  );
}

function countEarlyReturners(db: Database): Promise<number> {
  return countRows(
    db,
    sql`
      SELECT count(*)::int AS total FROM (
        SELECT users.id
        FROM users
        JOIN user_activity_days AS days
          ON days.user_id = users.id
         AND days.day >= (users.created_at AT TIME ZONE 'UTC')::date
         AND days.day < (users.created_at AT TIME ZONE 'UTC')::date + ${EARLY_RETURN_WINDOW_DAYS}::int
        GROUP BY users.id
        HAVING count(*) >= ${MINIMUM_ACTIVE_DAYS}::int
      ) AS early_returners`,
  );
}

async function countSavedSearches(
  db: Database,
): Promise<Record<SavedSearchStatus, SearchCount>> {
  const result = await db.execute<{
    status: SavedSearchStatus;
    searches: number;
    users: number;
  }>(sql`
    SELECT status::text AS status,
           count(*)::int AS searches,
           count(DISTINCT user_id)::int AS users
    FROM saved_searches
    GROUP BY status`);

  const counts: Record<SavedSearchStatus, SearchCount> = {
    active: { searches: 0, users: 0 },
    paused: { searches: 0, users: 0 },
    archived: { searches: 0, users: 0 },
  };
  for (const { status, searches, users } of result.rows) {
    counts[status] = { searches, users };
  }
  return counts;
}

function countUsersWithSeveralActiveSearches(db: Database): Promise<number> {
  return countRows(
    db,
    sql`
      SELECT count(*)::int AS total FROM (
        SELECT user_id
        FROM saved_searches
        WHERE status = 'active'
        GROUP BY user_id
        HAVING count(*) >= ${SEVERAL_ACTIVE_SEARCHES}::int
      ) AS several`,
  );
}

async function countRunsPerWeek(db: Database, now: Date) {
  const result = await db.execute<{
    weekStart: string;
    runs: number;
    searches: number;
  }>(sql`
    SELECT to_char(date_trunc('week', requested_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS "weekStart",
           count(*)::int AS runs,
           count(DISTINCT saved_search_id)::int AS searches
    FROM search_runs
    WHERE requested_at >= date_trunc('week', ${now.toISOString()}::timestamptz AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
                          - make_interval(weeks => ${WEEKS_OF_RUNS - 1}::int)
    GROUP BY 1
    ORDER BY 1`);
  return result.rows;
}

async function countApplicationsByStatus(
  db: Database,
): Promise<Record<ApplicationStatus, number>> {
  const result = await db.execute<{ status: ApplicationStatus; total: number }>(
    sql`SELECT status::text AS status, count(*)::int AS total FROM applications WHERE status IS NOT NULL GROUP BY status`,
  );

  const counts: Record<ApplicationStatus, number> = {
    saved: 0,
    applied: 0,
    interviewing: 0,
    withdrew: 0,
    rejected: 0,
    hired: 0,
  };
  for (const { status, total } of result.rows) {
    if (APPLICATION_STATUSES.includes(status)) counts[status] = total;
  }
  return counts;
}

export async function collectBetaMetrics(
  db: Database,
  now: Date,
): Promise<BetaMetrics> {
  return {
    signUps: await countSignUps(db),
    onboardingCompletions: await countOnboardingCompletions(db),
    activeOnTwoDaysWithinSevenDaysOfSignUp: await countEarlyReturners(db),
    savedSearches: await countSavedSearches(db),
    usersWithSeveralActiveSearches:
      await countUsersWithSeveralActiveSearches(db),
    runsPerWeek: await countRunsPerWeek(db, now),
    applicationsByStatus: await countApplicationsByStatus(db),
  };
}
