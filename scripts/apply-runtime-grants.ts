import { drizzle } from "drizzle-orm/node-postgres";
import { applyRuntimeGrants, RUNTIME_TABLE_GRANTS } from "../db/runtime-grants";
import { relations } from "../db/schema";

function requiredSetting(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set.`);
  return value;
}

async function main() {
  const databaseUrl = requiredSetting("DATABASE_URL");
  const role = requiredSetting("RUNTIME_DATABASE_ROLE");

  const database = drizzle(databaseUrl, { relations });
  try {
    await applyRuntimeGrants(database, role);
    console.log(
      JSON.stringify({
        role,
        tablesGranted: Object.keys(RUNTIME_TABLE_GRANTS).length,
      }),
    );
  } finally {
    await database.$client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
