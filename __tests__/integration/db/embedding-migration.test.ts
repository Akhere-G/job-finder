import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { endConnection, resetTestDatabase, testDb } from "./index";
import { applyAllMigrations, applyMigrationsBefore } from "./migration-steps";

const EMBEDDING_MIGRATION_MARKER = "embedding_input_hash";
const HEX_SHA256 = /^[0-9a-f]{64}$/;
const BOARD_ID = "00000000-0000-4000-8000-0000000000b1";
const EMPLOYER_ID = "00000000-0000-4000-8000-0000000000e1";
const JOB_WITH_TEXT_ID = "00000000-0000-4000-8000-0000000000a1";
const JOB_WITHOUT_TEXT_ID = "00000000-0000-4000-8000-0000000000a2";

async function insertV2Job(
  id: string,
  title: string,
  locationText: string | null,
  description: string | null,
): Promise<void> {
  await testDb.execute(sql`
    INSERT INTO jobs (
      id, board_id, external_source, external_id, title, location_text,
      description, apply_url, first_seen_at, last_seen_at, content_hash,
      content_changed_at
    ) VALUES (
      ${id}, ${BOARD_ID}, 'ashby', ${`external-${id}`}, ${title}, ${locationText},
      ${description}, 'https://jobs.ashbyhq.com/employer/job', now(), now(),
      ${`content-hash-${id}`}, now()
    )
  `);
}

async function seedV2Jobs(): Promise<void> {
  await testDb.execute(
    sql`INSERT INTO employers (id, name) VALUES (${EMPLOYER_ID}, 'Employer')`,
  );
  await testDb.execute(sql`
    INSERT INTO employer_boards (id, employer_id, provider, board_token)
    VALUES (${BOARD_ID}, ${EMPLOYER_ID}, 'ashby', 'employer')
  `);
  await insertV2Job(
    JOB_WITH_TEXT_ID,
    "Backend Engineer",
    "London, UK",
    "Build services with TypeScript.",
  );
  await insertV2Job(JOB_WITHOUT_TEXT_ID, "Data Engineer", null, null);
}

describe("embedding migration from the V2 schema", () => {
  beforeAll(async () => {
    await applyMigrationsBefore(EMBEDDING_MIGRATION_MARKER);
    await seedV2Jobs();
    await applyAllMigrations();
  });
  afterAll(async () => {
    await resetTestDatabase();
    await endConnection();
  });

  it("backfills a distinct 64-character hash for every existing job, including jobs with no location or description", async () => {
    const result = await testDb.execute<{
      id: string;
      embedding_input_hash: string;
    }>(sql`SELECT id, embedding_input_hash FROM jobs ORDER BY id`);

    expect(result.rows.map((row) => row.id)).toEqual([
      JOB_WITH_TEXT_ID,
      JOB_WITHOUT_TEXT_ID,
    ]);
    const hashes = result.rows.map((row) => row.embedding_input_hash);
    for (const hash of hashes) {
      expect(hash).toMatch(HEX_SHA256);
    }
    expect(new Set(hashes).size).toBe(hashes.length);
  });

  it("leaves the existing jobs with no embedding", async () => {
    const result = await testDb.execute<{ embedding: string | null }>(
      sql`SELECT embedding::text AS embedding FROM jobs`,
    );

    expect(result.rows).toEqual([{ embedding: null }, { embedding: null }]);
  });
});
