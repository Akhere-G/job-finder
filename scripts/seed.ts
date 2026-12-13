import { drizzle } from "drizzle-orm/node-postgres";
import seedData from "../lib/employers/seed-data.json";
import { parseSeedData, seedEmployersAndBoards } from "../lib/employers/seed";
import { relations } from "../db/schema";

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set.");
  }

  const database = drizzle(databaseUrl, { relations });
  try {
    await seedEmployersAndBoards(database, parseSeedData(seedData));
  } finally {
    await database.$client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
