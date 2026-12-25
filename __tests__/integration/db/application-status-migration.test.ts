import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { endConnection, resetTestDatabase, testDb } from "./index";
import { applyAllMigrations, applyMigrationsBefore } from "./migration-steps";

const APPLICATION_STATUS_MIGRATION_MARKER = "'interviewing'";
const USER_ID = "00000000-0000-4000-8000-0000000000c1";
const EMPLOYER_ID = "00000000-0000-4000-8000-0000000000e1";
const BOARD_ID = "00000000-0000-4000-8000-0000000000b1";

const OLD_ROWS = [
  { status: "not_applied", reviewState: "saved" },
  { status: "not_applied", reviewState: "opened" },
  { status: "not_applied", reviewState: "dismissed" },
  { status: "applied", reviewState: "saved" },
  { status: "applied", reviewState: "opened" },
  { status: "user_withdrew", reviewState: "opened" },
  { status: "company_rejected", reviewState: "dismissed" },
] as const;

const EXPECTED_ROWS = [
  { status: "saved", reviewState: "opened" },
  { status: null, reviewState: "opened" },
  { status: null, reviewState: "dismissed" },
  { status: "applied", reviewState: "opened" },
  { status: "applied", reviewState: "opened" },
  { status: "withdrew", reviewState: "opened" },
  { status: "rejected", reviewState: "dismissed" },
];

function jobIdFor(index: number): string {
  return `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`;
}

async function seedOldApplications(): Promise<void> {
  await testDb.execute(sql`
    INSERT INTO users (id, name, email, email_verified, created_at, updated_at)
    VALUES (${USER_ID}, 'User', 'user@example.com', false, now(), now())
  `);
  await testDb.execute(
    sql`INSERT INTO employers (id, name) VALUES (${EMPLOYER_ID}, 'Employer')`,
  );
  await testDb.execute(sql`
    INSERT INTO employer_boards (id, employer_id, provider, board_token)
    VALUES (${BOARD_ID}, ${EMPLOYER_ID}, 'ashby', 'employer')
  `);
  for (const [index, row] of OLD_ROWS.entries()) {
    const jobId = jobIdFor(index);
    await testDb.execute(sql`
      INSERT INTO jobs (
        id, board_id, external_source, external_id, title, apply_url,
        first_seen_at, last_seen_at, content_hash, content_changed_at,
        embedding_input_hash
      ) VALUES (
        ${jobId}, ${BOARD_ID}, 'ashby', ${jobId}, 'Engineer',
        'https://jobs.ashbyhq.com/employer/job', now(), now(), ${jobId}, now(),
        ${"a".repeat(64)}
      )
    `);
    await testDb.execute(sql`
      INSERT INTO applications (user_id, job_id, status, review_state, status_changed_at)
      VALUES (
        ${USER_ID}, ${jobId}, ${row.status}::application_status,
        ${row.reviewState}::review_state, now()
      )
    `);
  }
}

describe("application status migration", () => {
  beforeAll(async () => {
    await applyMigrationsBefore(APPLICATION_STATUS_MIGRATION_MARKER);
    await seedOldApplications();
    await applyAllMigrations();
  });
  afterAll(async () => {
    await resetTestDatabase();
    await endConnection();
  });

  it("maps every old status and review state to the new vocabulary", async () => {
    const result = await testDb.execute<{
      status: string | null;
      review_state: string;
    }>(sql`SELECT status, review_state FROM applications ORDER BY job_id`);

    expect(
      result.rows.map((row) => ({
        status: row.status,
        reviewState: row.review_state,
      })),
    ).toEqual(EXPECTED_ROWS);
  });
});
