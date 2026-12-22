import { eq } from "drizzle-orm";
import { profiles } from "../../../db/profile-schema";
import { savedSearches } from "../../../db/saved-search-schema";
import { searchRuns } from "../../../db/search-run-schema";
import type * as z from "zod";
import type { BoardAdapters } from "../../../lib/jobs/refresh-board";
import { searchCriteriaSchema } from "../../../lib/search/criteria";
import { testDb } from "./index";

export const CRITERIA_INPUT: z.input<typeof searchCriteriaSchema> = {
  roles: ["Backend Engineer"],
  location: "london",
  workMode: "remote",
  yearsExperience: 4,
  skills: ["TypeScript"],
};

export const PROFILE_INPUT = {
  summary: "Backend engineer working on payments APIs",
  skills: ["TypeScript", "PostgreSQL"],
  yearsExperience: 4,
};

export const DEFAULT_NAME = "Backend Engineer in London";

export const unexpectedFetch = {
  fetchBoard: async () => {
    throw new Error("No board should be fetched in this test");
  },
};

export const ADAPTERS: BoardAdapters = {
  greenhouse: unexpectedFetch,
  lever: unexpectedFetch,
  ashby: unexpectedFetch,
};

export async function profilesOf(userId: string) {
  return testDb.select().from(profiles).where(eq(profiles.userId, userId));
}

export async function savedSearchesOf(userId: string) {
  return testDb
    .select()
    .from(savedSearches)
    .where(eq(savedSearches.userId, userId))
    .orderBy(savedSearches.createdAt, savedSearches.id);
}

export async function allRuns() {
  return testDb.select().from(searchRuns);
}
