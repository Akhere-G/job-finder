import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { MIGRATIONS_FOLDER, resetTestDatabase, testDb } from "./index";

const MIGRATION_FILE = "migration.sql";
const SCRATCH_FOLDER_PREFIX = "buzzscout-migrations-";

function migrationFolders(): string[] {
  return readdirSync(MIGRATIONS_FOLDER, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

function mentions(folder: string, marker: string): boolean {
  const sqlText = readFileSync(
    path.join(MIGRATIONS_FOLDER, folder, MIGRATION_FILE),
    "utf8",
  );
  return sqlText.includes(marker);
}

export async function applyMigrationsBefore(marker: string): Promise<void> {
  const folders = migrationFolders();
  const firstMatch = folders.findIndex((folder) => mentions(folder, marker));
  const earlier = firstMatch === -1 ? folders : folders.slice(0, firstMatch);
  const scratch = mkdtempSync(path.join(tmpdir(), SCRATCH_FOLDER_PREFIX));
  try {
    for (const folder of earlier) {
      mkdirSync(path.join(scratch, folder));
      cpSync(path.join(MIGRATIONS_FOLDER, folder), path.join(scratch, folder), {
        recursive: true,
      });
    }
    await resetTestDatabase(scratch);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

export async function applyAllMigrations(): Promise<void> {
  await migrate(testDb, { migrationsFolder: MIGRATIONS_FOLDER });
}
