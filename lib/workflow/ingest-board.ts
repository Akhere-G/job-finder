import { eq } from "drizzle-orm";
import { z } from "zod";
import { employerBoards } from "@/db/schema";
import type { EmployerBoard } from "@/db/employer-schema";
import type { Database } from "@/db/types";
import { londonDate } from "@/lib/domain/london-date";
import {
  claimBoardById,
  refreshBoardWithCounts,
  type BoardAdapters,
  type RefreshOutcome,
  type RefreshResult,
} from "@/lib/jobs/refresh-board";
import { idSchema, runDateSchema } from "./workflow-input";

export class BoardNotFoundError extends Error {}

export type IngestBoardDeps = {
  db: Database;
  adapters: BoardAdapters;
  now: () => Date;
};

export type IngestBoardResult = {
  boardId: string;
  outcome: RefreshResult | "skipped";
  jobsUpserted: number;
  jobsClosed: number;
  jobsFiltered: number;
  jobsDeleted: number;
};

type JobCounts = Omit<RefreshOutcome, "result">;

const NO_JOB_CHANGES: JobCounts = {
  jobsUpserted: 0,
  jobsClosed: 0,
  jobsFiltered: 0,
  jobsDeleted: 0,
};

const inputSchema = z.object({
  boardId: idSchema,
  runDate: runDateSchema,
});

function resultFor(
  boardId: string,
  outcome: IngestBoardResult["outcome"],
  counts: JobCounts = NO_JOB_CHANGES,
): IngestBoardResult {
  return { boardId, outcome, ...counts };
}

async function readBoard(db: Database, boardId: string) {
  const [board] = await db
    .select({
      active: employerBoards.active,
      lastSuccessfulFetchAt: employerBoards.lastSuccessfulFetchAt,
    })
    .from(employerBoards)
    .where(eq(employerBoards.id, boardId));
  if (!board) throw new BoardNotFoundError("Board not found");
  return board;
}

function shouldSkip(
  board: Pick<EmployerBoard, "active" | "lastSuccessfulFetchAt">,
  runDate: string,
): boolean {
  if (!board.active) return true;
  if (!board.lastSuccessfulFetchAt) return false;
  return londonDate(board.lastSuccessfulFetchAt) === runDate;
}

async function resultForFailedClaim(
  db: Database,
  boardId: string,
  runDate: string,
): Promise<IngestBoardResult> {
  const board = await readBoard(db, boardId);
  return resultFor(
    boardId,
    shouldSkip(board, runDate) ? "skipped" : "lease_lost",
  );
}

export async function ingestBoard(
  { db, adapters, now }: IngestBoardDeps,
  input: unknown,
): Promise<IngestBoardResult> {
  const { boardId, runDate } = inputSchema.parse(input);
  if (shouldSkip(await readBoard(db, boardId), runDate)) {
    return resultFor(boardId, "skipped");
  }

  const startedAt = now();
  const claimed = await claimBoardById(db, boardId, startedAt, runDate);
  if (!claimed) return resultForFailedClaim(db, boardId, runDate);

  const { result, ...counts } = await refreshBoardWithCounts(
    db,
    adapters,
    claimed,
    startedAt,
  );
  return resultFor(boardId, result, counts);
}
