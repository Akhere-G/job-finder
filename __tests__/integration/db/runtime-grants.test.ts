import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  applyRuntimeGrants,
  RUNTIME_PRIVILEGES,
  RUNTIME_TABLE_GRANTS,
} from "../../../db/runtime-grants";
import { endConnection, testDb } from "./index";

const TEST_ROLE = "buzzscout_runtime_test";
const MISSING_ROLE = "buzzscout_role_that_does_not_exist";

type PrivilegeRow = { table_name: string; privilege: string; granted: boolean };

async function grantedPrivileges(): Promise<Record<string, string[]>> {
  const result = await testDb.execute<PrivilegeRow>(sql`
    SELECT c.relname AS table_name, p.privilege,
      has_table_privilege(${TEST_ROLE}, c.oid, p.privilege) AS granted
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    CROSS JOIN unnest(string_to_array(${RUNTIME_PRIVILEGES.join(",")}, ',')) AS p(privilege)
    WHERE n.nspname = 'public' AND c.relkind = 'r'
  `);
  const granted: Record<string, string[]> = {};
  for (const row of result.rows) {
    granted[row.table_name] ??= [];
    if (row.granted) granted[row.table_name].push(row.privilege);
  }
  for (const privileges of Object.values(granted)) privileges.sort();
  return granted;
}

function expectedPrivileges(): Record<string, string[]> {
  const expected: Record<string, string[]> = {};
  for (const [table, privileges] of Object.entries(RUNTIME_TABLE_GRANTS)) {
    expected[table] = [...privileges].sort();
  }
  return expected;
}

describe("applyRuntimeGrants", () => {
  beforeAll(async () => {
    await testDb.execute(
      sql.raw(`DO $$ BEGIN
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${TEST_ROLE}') THEN
          CREATE ROLE ${TEST_ROLE} NOLOGIN;
        END IF;
      END $$`),
    );
  });

  afterAll(async () => {
    await endConnection();
  });

  it("gives the role exactly the listed privileges on every migrated table, and can run again", async () => {
    await applyRuntimeGrants(testDb, TEST_ROLE);
    await applyRuntimeGrants(testDb, TEST_ROLE);

    expect(await grantedPrivileges()).toEqual(expectedPrivileges());
  });

  it("refuses a role that does not exist", async () => {
    await expect(applyRuntimeGrants(testDb, MISSING_ROLE)).rejects.toThrow(
      MISSING_ROLE,
    );
  });
});
