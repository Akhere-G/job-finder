import { and, desc, eq, lt, or } from "drizzle-orm";
import * as z from "zod";
import { searchRuns } from "@/db/schema";
import type { SearchRun } from "@/db/search-run-schema";
import type { Database } from "@/db/types";
import { isUuid } from "./saved-search-queries";

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

type RunCursor = { requestedAt: Date; id: string };

export type RunHistoryPage = { runs: SearchRun[]; nextCursor: string | null };

const cursorPayloadSchema = z.strictObject({
  requestedAt: z.iso.datetime(),
  id: z.guid(),
});

function encodeCursor({ requestedAt, id }: RunCursor): string {
  const payload = { requestedAt: requestedAt.toISOString(), id };
  return Buffer.from(JSON.stringify(payload)).toString("base64url");
}

function decodeCursor(value: string): RunCursor | undefined {
  try {
    const payload = cursorPayloadSchema.safeParse(
      JSON.parse(Buffer.from(value, "base64url").toString("utf8")),
    );
    if (!payload.success) return;
    return {
      requestedAt: new Date(payload.data.requestedAt),
      id: payload.data.id,
    };
  } catch {
    return;
  }
}

const cursorSchema = z.string().transform((value, context) => {
  const cursor = decodeCursor(value);
  if (!cursor) {
    context.addIssue({
      code: "custom",
      message: "Use the cursor from the previous page.",
    });
    return z.NEVER;
  }
  return cursor;
});

export const runHistoryQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .default(DEFAULT_PAGE_SIZE),
  cursor: cursorSchema.optional(),
});

export type RunHistoryQuery = z.output<typeof runHistoryQuerySchema>;

function isOlderThan({ requestedAt, id }: RunCursor) {
  return or(
    lt(searchRuns.requestedAt, requestedAt),
    and(eq(searchRuns.requestedAt, requestedAt), lt(searchRuns.id, id)),
  );
}

export async function listRunHistory(
  db: Database,
  searchId: string,
  { limit, cursor }: RunHistoryQuery,
): Promise<RunHistoryPage> {
  const rows = await db
    .select()
    .from(searchRuns)
    .where(
      and(
        eq(searchRuns.savedSearchId, searchId),
        cursor && isOlderThan(cursor),
      ),
    )
    .orderBy(desc(searchRuns.requestedAt), desc(searchRuns.id))
    .limit(limit + 1);

  const runs = rows.slice(0, limit);
  const lastRun = runs[runs.length - 1];
  const hasMore = rows.length > limit;
  return {
    runs,
    nextCursor: hasMore && lastRun ? encodeCursor(lastRun) : null,
  };
}

export async function findRunOf(
  db: Database,
  searchId: string,
  runId: string,
): Promise<SearchRun | undefined> {
  if (!isUuid(runId)) return;
  const [run] = await db
    .select()
    .from(searchRuns)
    .where(
      and(eq(searchRuns.id, runId), eq(searchRuns.savedSearchId, searchId)),
    );
  return run;
}

export async function findRunByIdempotencyKey(
  db: Database,
  searchId: string,
  idempotencyKey: string,
): Promise<SearchRun | undefined> {
  const [run] = await db
    .select()
    .from(searchRuns)
    .where(
      and(
        eq(searchRuns.savedSearchId, searchId),
        eq(searchRuns.idempotencyKey, idempotencyKey),
      ),
    );
  return run;
}
