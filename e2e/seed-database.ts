import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { employerBoards, employers, jobs, relations } from "../db/schema";
import type { BoardSnapshot } from "../lib/ats/job-api";
import { refreshBoard } from "../lib/jobs/refresh-board";

export const employerName = "Playwright Engineering";
export const bestTitle = "Backend Engineer";
export const postingUrl = "https://jobs.ashbyhq.com/playwright/";

export default async function seedDatabase() {
  const databaseUrl = process.env.E2E_DATABASE_URL;
  if (!databaseUrl || !new URL(databaseUrl).pathname.endsWith("_e2e_test")) {
    throw new Error(
      "E2E_DATABASE_URL must point at a database ending in _e2e_test.",
    );
  }

  const db = drizzle(databaseUrl, { relations });
  const employerId = randomUUID();
  const boardId = randomUUID();
  const now = new Date();
  const snapshot: BoardSnapshot = {
    complete: true,
    jobs: [bestTitle, "Support Engineer", "Data Engineer", "QA Engineer"].map(
      (title, index) => ({
        externalSource: "ashby",
        externalId: `${boardId}-${index}`,
        title,
        locationText: "London, UK",
        locationScope: "uk",
        locationPlaces: ["London"],
        seniority: "unknown",
        workMode: "hybrid",
        salaryMin: 52000,
        salaryMax: 65000,
        salaryCurrency: "GBP",
        salaryPeriod: "year",
        description: "Build and maintain services using TypeScript.",
        applyUrl: `${postingUrl}${index}`,
        postedAt: null,
      }),
    ),
  };
  const fakeAdapter = { fetchBoard: async () => snapshot };

  async function cleanup() {
    try {
      await db.transaction(async (tx) => {
        await tx.delete(jobs).where(eq(jobs.boardId, boardId));
        await tx.delete(employerBoards).where(eq(employerBoards.id, boardId));
        await tx.delete(employers).where(eq(employers.id, employerId));
      });
    } finally {
      await db.$client.end();
    }
  }

  try {
    await migrate(db, { migrationsFolder: "./db/drizzle" });
  } catch (error) {
    await db.$client.end();
    throw error;
  }

  try {
    await db.insert(employers).values({ id: employerId, name: employerName });
    const [board] = await db
      .insert(employerBoards)
      .values({
        id: boardId,
        employerId,
        provider: "ashby",
        boardToken: boardId,
        fetchLeaseToken: randomUUID(),
      })
      .returning();
    const outcome = await refreshBoard(
      db,
      { ashby: fakeAdapter, greenhouse: fakeAdapter, lever: fakeAdapter },
      board,
      now,
    );
    if (outcome !== "refreshed")
      throw new Error("Fake ATS seed did not refresh.");
  } catch (error) {
    await cleanup();
    throw error;
  }

  return cleanup;
}
