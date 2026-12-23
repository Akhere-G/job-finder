import { and, asc, eq, lt } from "drizzle-orm";
import { z } from "zod";
import { providerEnum } from "@/db/enums";
import { employerBoards } from "@/db/employer-schema";
import { savedSearches } from "@/db/saved-search-schema";
import { searchRuns } from "@/db/search-run-schema";
import type { Database } from "@/db/types";
import { runDateSchema } from "./workflow-input";

const DISPATCH_TIMEOUT_MINUTES = 60;
const MINUTE_MS = 60 * 1000;
export const DISPATCH_TIMEOUT_ERROR_CODE = "dispatch_timeout";

type Provider = (typeof providerEnum.enumValues)[number];

export type PrepareDailyRunDeps = {
  db: Database;
  now: () => Date;
};

export type PrepareDailyRunResult = {
  runDate: string;
  boardIdsByProvider: Record<Provider, string[]>;
  savedSearchIds: string[];
  failedOnDemandRuns: number;
};

const inputSchema = z.object({ runDate: runDateSchema });

async function failStaleOnDemandRuns(db: Database, now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - DISPATCH_TIMEOUT_MINUTES * MINUTE_MS);
  const failed = await db
    .update(searchRuns)
    .set({
      status: "failed",
      errorCode: DISPATCH_TIMEOUT_ERROR_CODE,
      completedAt: now,
      leaseExpiresAt: null,
    })
    .where(
      and(
        eq(searchRuns.trigger, "on_demand"),
        eq(searchRuns.status, "pending"),
        lt(searchRuns.requestedAt, cutoff),
      ),
    )
    .returning({ id: searchRuns.id });
  return failed.length;
}

async function readBoardIdsByProvider(
  db: Database,
): Promise<Record<Provider, string[]>> {
  const boards = await db
    .select({ id: employerBoards.id, provider: employerBoards.provider })
    .from(employerBoards)
    .where(eq(employerBoards.active, true))
    .orderBy(asc(employerBoards.id));

  const boardIdsByProvider: Record<Provider, string[]> = {
    greenhouse: [],
    lever: [],
    ashby: [],
  };
  for (const { id, provider } of boards) {
    boardIdsByProvider[provider].push(id);
  }
  return boardIdsByProvider;
}

async function readActiveSavedSearchIds(db: Database): Promise<string[]> {
  const searches = await db
    .select({ id: savedSearches.id })
    .from(savedSearches)
    .where(eq(savedSearches.status, "active"))
    .orderBy(asc(savedSearches.id));
  return searches.map(({ id }) => id);
}

export async function prepareDailyRun(
  { db, now }: PrepareDailyRunDeps,
  input: unknown,
): Promise<PrepareDailyRunResult> {
  const { runDate } = inputSchema.parse(input);

  const failedOnDemandRuns = await failStaleOnDemandRuns(db, now());
  return {
    runDate,
    boardIdsByProvider: await readBoardIdsByProvider(db),
    savedSearchIds: await readActiveSavedSearchIds(db),
    failedOnDemandRuns,
  };
}
