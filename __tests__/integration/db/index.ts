import { drizzle } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { loadEnv } from "vite";
import {
  accounts,
  employerBoards,
  employers,
  jobs,
  relations,
  sessions,
  users,
  verifications,
} from "../../../db/schema";
import { testFactories } from "./factories";
import { assertTestDatabaseUrl } from "./test-database-url";

const ENV_MODE = "test";
const LOAD_ALL_VARIABLES = "";
export const MIGRATIONS_FOLDER = "./db/drizzle";

const env = loadEnv(ENV_MODE, process.cwd(), LOAD_ALL_VARIABLES);
export const TEST_DATABASE_URL = assertTestDatabaseUrl(env.TEST_DATABASE_URL);

export const testDb = drizzle(TEST_DATABASE_URL, { relations });

export async function resetTestDatabase(
  migrationsFolder: string = MIGRATIONS_FOLDER,
): Promise<void> {
  await testDb.execute(sql`DROP SCHEMA IF EXISTS drizzle CASCADE;`);
  await testDb.execute(sql`DROP SCHEMA IF EXISTS public CASCADE;`);
  await testDb.execute(sql`CREATE SCHEMA public;`);
  await migrate(testDb, { migrationsFolder });
}

export async function emptyTables(): Promise<void> {
  await testDb.execute(
    sql`TRUNCATE TABLE ${jobs}, ${employerBoards}, ${employers} CASCADE;`,
  );
  testFactories.resetSequence();
}

export async function emptyAuthTables(): Promise<void> {
  await testDb.execute(
    sql`TRUNCATE TABLE ${sessions}, ${accounts}, ${verifications}, ${users} CASCADE;`,
  );
}

export async function endConnection(): Promise<void> {
  await testDb.$client.end();
}
