import { cacheLife } from "next/cache";
import { db } from "@/db/client";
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
