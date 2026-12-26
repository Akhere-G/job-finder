import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import {
  applications,
  dailyMatches,
  employerBoards,
  employers,
  jobs,
  relations,
} from "../db/schema";
import type { BoardSnapshot } from "../lib/ats/job-api";
import { refreshBoard } from "../lib/jobs/refresh-board";

export const employerName = "Playwright Engineering";
export const bestTitle = "Backend Engineer";
export const postingUrl = "https://jobs.ashbyhq.com/playwright/";
export const closedJobId = "a33b4f60-0cb0-4a55-9276-c686a1bf6757";
export const jobDescription = "Build and maintain services using TypeScript.";
export const pagingTitle = "Paging Engineer";
export const pagingJobCount = 25;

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
        locationHints: [],
        seniority: "unknown",
        workMode: "hybrid",
        salaryMin: 52000,
        salaryMax: 65000,
        salaryCurrency: "GBP",
        salaryPeriod: "year",
        description: jobDescription,
        applyUrl: `${postingUrl}${index}`,
        postedAt: new Date("2026-12-03T12:00:00Z"),
      }),
    ),
  };
  snapshot.jobs.push(
    ...Array.from({ length: pagingJobCount }, (_, index) => ({
      externalSource: "ashby" as const,
      externalId: `${boardId}-paging-${index + 1}`,
      title: `${pagingTitle} ${index + 1}`,
      locationText: "London, UK",
      locationScope: "uk" as const,
      locationPlaces: ["London"],
      locationHints: [],
      seniority: "unknown" as const,
      workMode: "remote" as const,
      salaryMin: 40000 + index * 1000,
      salaryMax: 40000 + index * 1000,
      salaryCurrency: "GBP" as const,
      salaryPeriod: "year" as const,
      description: jobDescription,
      applyUrl: `${postingUrl}paging-${index + 1}`,
      postedAt: new Date("2026-12-03T12:00:00Z"),
    })),
  );
  const fakeAdapter = { fetchBoard: async () => snapshot };

  async function cleanup() {
    try {
      await db.transaction(async (tx) => {
        const boardJobIds = tx
          .select({ id: jobs.id })
          .from(jobs)
          .where(eq(jobs.boardId, boardId));
        await tx
          .delete(dailyMatches)
          .where(inArray(dailyMatches.jobId, boardJobIds));
        await tx
          .delete(applications)
          .where(inArray(applications.jobId, boardJobIds));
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
    await db.insert(jobs).values({
      id: closedJobId,
      boardId,
      title: "Closed Engineer role",
      externalId: `${boardId}-closed`,
      externalSource: "ashby",
      description: jobDescription,
      applyUrl: `${postingUrl}closed`,
      firstSeenAt: now,
      lastSeenAt: now,
      closedAt: now,
      contentChangedAt: now,
      contentHash: "playwright-closed-role",
      embeddingInputHash: "f".repeat(64),
    });
  } catch (error) {
    await cleanup();
    throw error;
  }

  return cleanup;
}
