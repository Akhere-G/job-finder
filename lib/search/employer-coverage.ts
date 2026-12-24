import { and, count, eq, isNull, ne } from "drizzle-orm";
import { employerBoards, employers, jobs } from "@/db/schema";
import type { Database, Transaction } from "@/db/types";
import {
  sortEmployersByName,
  toEmployerLastChecked,
} from "@/lib/domain/employer-directory";
import {
  readActiveBoards,
  readCatalogueSnapshot,
  summariseCatalogue,
} from "./catalogue";

export type EmployerDirectoryEntry = {
  employerId: string;
  name: string;
  websiteUrl: string | null;
  openUkJobCount: number;
  lastCheckedAt: Date | null;
};

export type CoverageSummary = {
  employerCount: number;
  oldestCheckAt: Date | null;
};

function readBoardCoverage(tx: Transaction) {
  return tx
    .select({
      employerId: employers.id,
      name: employers.name,
      websiteUrl: employers.websiteUrl,
      lastSuccessfulFetchAt: employerBoards.lastSuccessfulFetchAt,
      openUkJobCount: count(jobs.id),
    })
    .from(employers)
    .innerJoin(
      employerBoards,
      and(
        eq(employerBoards.employerId, employers.id),
        eq(employerBoards.active, true),
      ),
    )
    .leftJoin(
      jobs,
      and(
        eq(jobs.boardId, employerBoards.id),
        isNull(jobs.closedAt),
        ne(jobs.locationScope, "non_uk"),
      ),
    )
    .groupBy(employers.id, employerBoards.id);
}

export async function readEmployerDirectory(
  db: Database,
): Promise<EmployerDirectoryEntry[]> {
  const boards = await readCatalogueSnapshot(db, readBoardCoverage);

  const byEmployer = new Map<
    string,
    {
      entry: Omit<EmployerDirectoryEntry, "lastCheckedAt">;
      checks: (Date | null)[];
    }
  >();
  for (const board of boards) {
    const existing = byEmployer.get(board.employerId);
    if (existing) {
      existing.entry.openUkJobCount += board.openUkJobCount;
      existing.checks.push(board.lastSuccessfulFetchAt);
      continue;
    }
    byEmployer.set(board.employerId, {
      entry: {
        employerId: board.employerId,
        name: board.name,
        websiteUrl: board.websiteUrl,
        openUkJobCount: board.openUkJobCount,
      },
      checks: [board.lastSuccessfulFetchAt],
    });
  }

  const entries: EmployerDirectoryEntry[] = [];
  for (const { entry, checks } of byEmployer.values()) {
    entries.push({ ...entry, lastCheckedAt: toEmployerLastChecked(checks) });
  }
  return sortEmployersByName(entries);
}

export async function readCoverageSummary(
  db: Database,
): Promise<CoverageSummary> {
  const boards = await readCatalogueSnapshot(db, readActiveBoards);
  return summariseCatalogue(boards);
}
