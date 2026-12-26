import { sql } from "drizzle-orm";
import type { Database } from "@/db/types";
import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
} from "@/lib/domain/application-transitions";

const EARLY_RETURN_WINDOW_DAYS = 7;
const MINIMUM_ACTIVE_DAYS = 2;
const WEEKS_OF_RUNS = 8;

export type BetaMetrics = {
  signUps: number;
  onboardingCompletions: number;
  activeOnTwoDaysWithinSevenDaysOfSignUp: number;
  matchRunsPerWeek: { weekStart: string; runs: number; users: number }[];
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

async function countMatchRunsPerWeek(db: Database, now: Date) {
  const result = await db.execute<{
    weekStart: string;
    runs: number;
    users: number;
  }>(sql`
    SELECT to_char(date_trunc('week', requested_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS "weekStart",
           count(*)::int AS runs,
           count(DISTINCT user_id)::int AS users
    FROM match_runs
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
    matchRunsPerWeek: await countMatchRunsPerWeek(db, now),
    applicationsByStatus: await countApplicationsByStatus(db),
  };
}
