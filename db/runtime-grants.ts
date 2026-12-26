import { sql } from "drizzle-orm";
import type { Database } from "./types";

export const RUNTIME_PRIVILEGES = [
  "SELECT",
  "INSERT",
  "UPDATE",
  "DELETE",
] as const;

export type RuntimePrivilege = (typeof RUNTIME_PRIVILEGES)[number];

const READ: readonly RuntimePrivilege[] = ["SELECT"];
const READ_WRITE: readonly RuntimePrivilege[] = RUNTIME_PRIVILEGES;

export const RUNTIME_TABLE_GRANTS: Readonly<
  Record<string, readonly RuntimePrivilege[]>
> = {
  accounts: READ_WRITE,
  applications: READ_WRITE,
  daily_matches: READ_WRITE,
  employer_boards: READ,
  employers: READ,
  job_insights: READ,
  jobs: READ,
  match_runs: READ_WRITE,
  notification_deliveries: READ,
  notification_jobs: READ,
  notifications: ["SELECT", "UPDATE"],
  profile_experiences: READ_WRITE,
  profile_projects: READ_WRITE,
  profiles: READ_WRITE,
  sessions: READ_WRITE,
  user_activity_days: READ_WRITE,
  users: READ_WRITE,
  verifications: READ_WRITE,
};

const SCHEMA = "public";
const PLAIN_IDENTIFIER = /^[a-z_][a-z0-9_]*$/;

export class RuntimeRoleError extends Error {}

function quoted(identifier: string): string {
  return `"${identifier}"`;
}

function assertPlainIdentifier(role: string): void {
  if (!PLAIN_IDENTIFIER.test(role)) {
    throw new RuntimeRoleError(
      "The runtime role must be a lower-case Postgres identifier.",
    );
  }
}

export function runtimeGrantStatements(role: string): string[] {
  assertPlainIdentifier(role);
  const statements: string[] = [];
  for (const [table, privileges] of Object.entries(RUNTIME_TABLE_GRANTS)) {
    statements.push(
      `GRANT ${privileges.join(", ")} ON TABLE ${quoted(SCHEMA)}.${quoted(table)} TO ${quoted(role)}`,
    );
  }
  return statements;
}

async function roleExists(db: Database, role: string): Promise<boolean> {
  const result = await db.execute<{ found: number }>(
    sql`SELECT 1 AS found FROM pg_roles WHERE rolname = ${role}`,
  );
  return result.rows.length > 0;
}

export async function applyRuntimeGrants(
  db: Database,
  role: string,
): Promise<void> {
  const statements = runtimeGrantStatements(role);
  if (!(await roleExists(db, role))) {
    throw new RuntimeRoleError(`The role ${role} does not exist.`);
  }
  await db.transaction(async (tx) => {
    for (const statement of statements) {
      await tx.execute(sql.raw(statement));
    }
  });
}
