import { cacheLife } from "next/cache";
import { db } from "@/db/client";
import { isUuid } from "@/lib/api/is-uuid";
import type { DirectoryEmployer } from "@/lib/domain/employer-browse";
import {
  readCoverageSummary,
  readEmployerDirectory,
} from "@/lib/search/employer-coverage";

export type CoverageSummaryView = {
  employerCount: number;
  checkedAt: string | null;
};

export async function loadCoverageSummary(): Promise<CoverageSummaryView> {
  "use cache";
  cacheLife("hours");
  const { employerCount, oldestCheckAt } = await readCoverageSummary(db);
  return { employerCount, checkedAt: oldestCheckAt?.toISOString() ?? null };
}

export async function loadEmployerDirectory(): Promise<DirectoryEmployer[]> {
  "use cache";
  cacheLife("hours");
  return readEmployerDirectory(db);
}

export async function loadDirectoryEmployer(
  employerId: string,
): Promise<DirectoryEmployer | null> {
  if (!isUuid(employerId)) return null;
  const employers = await loadEmployerDirectory();
  return (
    employers.find((employer) => employer.employerId === employerId) ?? null
  );
}
