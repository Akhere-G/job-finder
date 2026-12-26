import { and, eq, isNull, ne } from "drizzle-orm";
import { employerBoards, employers, jobInsights, jobs } from "@/db/schema";
import type { Database, Transaction } from "@/db/types";
import type {
  DirectoryEmployer,
  DirectoryJob,
} from "@/lib/domain/employer-browse";
import type { SponsorRegisterCheck } from "@/lib/domain/employer-profile";
import {
  sortEmployersByName,
  toEmployerLastChecked,
} from "@/lib/domain/employer-directory";
import {
  readActiveBoards,
  readCatalogueSnapshot,
  summariseCatalogue,
} from "./catalogue";

export type CoverageSummary = {
  employerCount: number;
  oldestCheckAt: Date | null;
};

function readDirectoryBoards(tx: Transaction) {
  return tx
    .select({
      employerId: employers.id,
      name: employers.name,
      websiteUrl: employers.websiteUrl,
      sector: employers.sector,
      sizeBand: employers.sizeBand,
      visaSponsorListed: employers.visaSponsorListed,
      visaSponsorCheckedOn: employers.visaSponsorCheckedOn,
      lastSuccessfulFetchAt: employerBoards.lastSuccessfulFetchAt,
    })
    .from(employers)
    .innerJoin(
      employerBoards,
      and(
        eq(employerBoards.employerId, employers.id),
        eq(employerBoards.active, true),
      ),
    );
}

function readDirectoryJobs(tx: Transaction) {
  return tx
    .select({
      employerId: employerBoards.employerId,
      jobId: jobs.id,
      title: jobs.title,
      locationText: jobs.locationText,
      applyUrl: jobs.applyUrl,
      workMode: jobs.workMode,
      locationScope: jobs.locationScope,
      jobLocationKeys: jobs.jobLocationKeys,
      seniority: jobs.seniority,
      salaryMin: jobs.salaryMin,
      salaryMax: jobs.salaryMax,
      salaryCurrency: jobs.salaryCurrency,
      salaryPeriod: jobs.salaryPeriod,
      firstSeenAt: jobs.firstSeenAt,
      requiredSkills: jobInsights.requiredSkills,
      niceToHaveSkills: jobInsights.niceToHaveSkills,
    })
    .from(jobs)
    .innerJoin(
      employerBoards,
      and(eq(jobs.boardId, employerBoards.id), eq(employerBoards.active, true)),
    )
    .leftJoin(jobInsights, eq(jobInsights.jobId, jobs.id))
    .where(and(isNull(jobs.closedAt), ne(jobs.locationScope, "non_uk")));
}

type DirectoryJobRow = Awaited<ReturnType<typeof readDirectoryJobs>>[number];
type DirectoryBoardRow = Awaited<
  ReturnType<typeof readDirectoryBoards>
>[number];

function toSponsorRegister({
  visaSponsorListed,
  visaSponsorCheckedOn,
}: DirectoryBoardRow): SponsorRegisterCheck | null {
  if (visaSponsorListed === null || visaSponsorCheckedOn === null) return null;
  return { listed: visaSponsorListed, checkedOn: visaSponsorCheckedOn };
}

function uniqueSkills(row: DirectoryJobRow): string[] {
  const skills = new Set<string>();
  for (const skill of row.requiredSkills ?? []) skills.add(skill);
  for (const skill of row.niceToHaveSkills ?? []) skills.add(skill);
  return [...skills];
}

function toDirectoryJob(row: DirectoryJobRow): DirectoryJob {
  return {
    jobId: row.jobId,
    title: row.title,
    locationText: row.locationText,
    applyUrl: row.applyUrl,
    workMode: row.workMode,
    locationScope: row.locationScope,
    jobLocationKeys: row.jobLocationKeys,
    seniority: row.seniority,
    salaryMin: row.salaryMin,
    salaryMax: row.salaryMax,
    salaryCurrency: row.salaryCurrency,
    salaryPeriod: row.salaryPeriod,
    firstSeenAt: row.firstSeenAt.toISOString(),
    skills: uniqueSkills(row),
  };
}

function groupJobsByEmployer(rows: readonly DirectoryJobRow[]) {
  const byEmployer = new Map<string, DirectoryJob[]>();
  for (const row of rows) {
    const employerJobs = byEmployer.get(row.employerId) ?? [];
    employerJobs.push(toDirectoryJob(row));
    byEmployer.set(row.employerId, employerJobs);
  }
  return byEmployer;
}

export async function readEmployerDirectory(
  db: Database,
): Promise<DirectoryEmployer[]> {
  const { boards, jobRows } = await readCatalogueSnapshot(db, async (tx) => ({
    boards: await readDirectoryBoards(tx),
    jobRows: await readDirectoryJobs(tx),
  }));
  const jobsByEmployer = groupJobsByEmployer(jobRows);

  const byEmployer = new Map<
    string,
    {
      employer: Omit<DirectoryEmployer, "lastCheckedAt" | "jobs">;
      checks: (Date | null)[];
    }
  >();
  for (const board of boards) {
    const existing = byEmployer.get(board.employerId);
    if (existing) {
      existing.checks.push(board.lastSuccessfulFetchAt);
      continue;
    }
    byEmployer.set(board.employerId, {
      employer: {
        employerId: board.employerId,
        name: board.name,
        websiteUrl: board.websiteUrl,
        sector: board.sector,
        sizeBand: board.sizeBand,
        sponsorRegister: toSponsorRegister(board),
      },
      checks: [board.lastSuccessfulFetchAt],
    });
  }

  const entries: DirectoryEmployer[] = [];
  for (const { employer, checks } of byEmployer.values()) {
    entries.push({
      ...employer,
      lastCheckedAt: toEmployerLastChecked(checks)?.toISOString() ?? null,
      jobs: jobsByEmployer.get(employer.employerId) ?? [],
    });
  }
  return sortEmployersByName(entries);
}

export async function readCoverageSummary(
  db: Database,
): Promise<CoverageSummary> {
  const boards = await readCatalogueSnapshot(db, readActiveBoards);
  return summariseCatalogue(boards);
}
