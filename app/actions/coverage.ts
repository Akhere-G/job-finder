import { cacheLife } from "next/cache";
import { db } from "@/db/client";
import {
  readCoverageSummary,
  readEmployerDirectory,
} from "@/lib/search/employer-coverage";

export type CoverageSummaryView = {
  employerCount: number;
  checkedAt: string | null;
};

export type EmployerDirectoryView = {
  employerId: string;
  name: string;
  websiteUrl: string | null;
  openUkJobCount: number;
  lastCheckedAt: string | null;
};

export async function loadCoverageSummary(): Promise<CoverageSummaryView> {
  "use cache";
  cacheLife("hours");
  const { employerCount, oldestCheckAt } = await readCoverageSummary(db);
  return { employerCount, checkedAt: oldestCheckAt?.toISOString() ?? null };
}

export async function loadEmployerDirectory(): Promise<
  EmployerDirectoryView[]
> {
  const entries = await readEmployerDirectory(db);
  const views: EmployerDirectoryView[] = [];
  for (const entry of entries) {
    views.push({
      ...entry,
      lastCheckedAt: entry.lastCheckedAt?.toISOString() ?? null,
    });
  }
  return views;
}
