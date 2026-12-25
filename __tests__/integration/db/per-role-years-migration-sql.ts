import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { MIGRATIONS_FOLDER, testDb } from "./index";

const MIGRATION_SUFFIX = "_per_role_years";
const STATEMENT_BREAKPOINT = "--> statement-breakpoint";

function perRoleYearsMigrationSql(): string {
  const folder = readdirSync(MIGRATIONS_FOLDER, { withFileTypes: true }).find(
    (entry) => entry.isDirectory() && entry.name.endsWith(MIGRATION_SUFFIX),
  );
  if (!folder) {
    throw new Error(
      `No migration folder ending in ${MIGRATION_SUFFIX} under ${MIGRATIONS_FOLDER}`,
    );
  }
  return readFileSync(
    path.join(MIGRATIONS_FOLDER, folder.name, "migration.sql"),
    "utf8",
  );
}

export async function runPerRoleYearsMigration(): Promise<void> {
  const statements = perRoleYearsMigrationSql()
    .split(STATEMENT_BREAKPOINT)
    .map((statement) => statement.trim())
    .filter((statement) => statement.length > 0);
  for (const statement of statements) {
    await testDb.$client.query(statement);
  }
}
