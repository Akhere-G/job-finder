import { and, eq, inArray, lt, notExists, or, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import {
  applications,
  dailyMatches,
  matchRuns,
  type relations,
} from "@/db/schema";
import type { MatchRun } from "@/db/daily-match-schema";
import type { Embedder } from "@/lib/embeddings/bedrock-embedder";
import {
  DAILY_MATCH_HYBRID_VERSION,
  DAILY_MATCH_LEASE_MS,
  DAILY_MATCH_LIMIT,
  DAILY_MATCH_RULES_VERSION,
} from "./daily-match-limits";
import { ensureMatchProfileEmbedding } from "./ensure-match-profile-embedding";
import { findDailyCandidates } from "./find-daily-candidates";
import {
  rankDailyCandidates,
  type RankedDailyMatch,
} from "./rank-daily-candidates";
import { readMatchProfile, type MatchProfile } from "./read-match-profile";

type Database = NodePgDatabase<typeof relations>;
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
type RunStatus = MatchRun["status"];

export type ExecuteDailyMatchDeps = {
  db: Database;
  now: () => Date;
  leaseMs?: number;
  embedder?: Embedder;
};

export type ExecuteDailyMatchResult =
  | { matchRunId: string; status: RunStatus }
  | { matchRunId: null; status: "no_profile" };

type ClaimedRun = { id: string; leaseExpiresAt: Date; profileVersion: number };
type Ranking = {
  matches: RankedDailyMatch[];
  candidateCount: number;
  scoringMethod: "rules" | "hybrid";
};

const MATCHING_FAILED = "matching_failed";

function claimable(profileVersion: number, now: Date) {
  return or(
    inArray(matchRuns.status, ["pending", "failed"]),
    and(eq(matchRuns.status, "running"), lt(matchRuns.leaseExpiresAt, now)),
    lt(matchRuns.profileVersion, profileVersion),
  );
}

async function claimRun(
  db: Database,
  profile: MatchProfile,
  runDate: string,
  now: Date,
  leaseMs: number,
): Promise<ClaimedRun | undefined> {
  await db
    .insert(matchRuns)
    .values({
      userId: profile.userId,
      runDate,
      profileVersion: profile.version,
      requestedAt: now,
    })
    .onConflictDoNothing();
  const [claimed] = await db
    .update(matchRuns)
    .set({
      status: "running",
      profileVersion: profile.version,
      leaseExpiresAt: new Date(now.getTime() + leaseMs),
      startedAt: now,
      completedAt: null,
      errorCode: null,
    })
    .where(
      and(
        eq(matchRuns.userId, profile.userId),
        eq(matchRuns.runDate, runDate),
        claimable(profile.version, now),
      ),
    )
    .returning({
      id: matchRuns.id,
      leaseExpiresAt: matchRuns.leaseExpiresAt,
      profileVersion: matchRuns.profileVersion,
    });
  if (!claimed?.leaseExpiresAt) return;
  return { ...claimed, leaseExpiresAt: claimed.leaseExpiresAt };
}

async function readRun(
  db: Database | Transaction,
  userId: string,
  runDate: string,
): Promise<ExecuteDailyMatchResult> {
  const [run] = await db
    .select({ id: matchRuns.id, status: matchRuns.status })
    .from(matchRuns)
    .where(and(eq(matchRuns.userId, userId), eq(matchRuns.runDate, runDate)));
  if (!run) return { matchRunId: null, status: "no_profile" };
  return { matchRunId: run.id, status: run.status };
}

function ownedRun(run: ClaimedRun) {
  return and(
    eq(matchRuns.id, run.id),
    eq(matchRuns.status, "running"),
    eq(matchRuns.leaseExpiresAt, run.leaseExpiresAt),
  );
}

async function rank(
  { db, embedder, now }: ExecuteDailyMatchDeps,
  profile: MatchProfile,
  runDate: string,
): Promise<Ranking> {
  const profileEmbedding = embedder
    ? await ensureMatchProfileEmbedding({ db, embedder, now: now() }, profile)
    : null;
  const candidates = await findDailyCandidates(db, {
    userId: profile.userId,
    runDate,
    profileEmbedding,
    unwantedSectors: profile.scoring.unwantedSectors,
  });
  return {
    matches: rankDailyCandidates(
      profile.scoring,
      candidates,
      now(),
      DAILY_MATCH_LIMIT,
    ),
    candidateCount: candidates.length,
    scoringMethod: profileEmbedding ? "hybrid" : "rules",
  };
}

function untouchedBy(userId: string) {
  return notExists(
    sql`(SELECT 1 FROM ${applications} WHERE ${applications.userId} = ${userId} AND ${applications.jobId} = ${dailyMatches.jobId})`,
  );
}

async function replaceTodaysMatches(
  tx: Transaction,
  userId: string,
  runDate: string,
): Promise<number> {
  const today = and(
    eq(dailyMatches.userId, userId),
    eq(dailyMatches.matchedOn, runDate),
  );
  await tx.delete(dailyMatches).where(and(today, untouchedBy(userId)));
  const [kept] = await tx
    .select({ count: sql<number>`count(*)::int` })
    .from(dailyMatches)
    .where(today);
  return kept?.count ?? 0;
}

async function insertMatches(
  tx: Transaction,
  run: ClaimedRun,
  userId: string,
  runDate: string,
  ranking: Ranking,
  limit: number,
  now: Date,
): Promise<number> {
  const chosen = ranking.matches.slice(0, Math.max(0, limit));
  if (chosen.length === 0) return 0;
  const scoringVersion =
    ranking.scoringMethod === "hybrid"
      ? DAILY_MATCH_HYBRID_VERSION
      : DAILY_MATCH_RULES_VERSION;
  const values = [];
  for (const match of chosen) {
    values.push({
      userId,
      jobId: match.jobId,
      matchRunId: run.id,
      matchedOn: runDate,
      score: match.score,
      verdict: match.assessment.verdict,
      badges: match.assessment.badges,
      reasons: match.assessment.reasons,
      scoringVersion,
      createdAt: now,
    });
  }
  const inserted = await tx
    .insert(dailyMatches)
    .values(values)
    .onConflictDoNothing()
    .returning({ id: dailyMatches.id });
  return inserted.length;
}

async function finishRun(
  db: Database,
  run: ClaimedRun,
  profile: MatchProfile,
  runDate: string,
  ranking: Ranking,
  now: Date,
): Promise<ExecuteDailyMatchResult> {
  return db.transaction(async (tx) => {
    const [owned] = await tx
      .select({ id: matchRuns.id })
      .from(matchRuns)
      .where(ownedRun(run))
      .for("update");
    if (!owned) return readRun(tx, profile.userId, runDate);

    const kept = await replaceTodaysMatches(tx, profile.userId, runDate);
    const resultCount = await insertMatches(
      tx,
      run,
      profile.userId,
      runDate,
      ranking,
      DAILY_MATCH_LIMIT - kept,
      now,
    );
    await tx
      .update(matchRuns)
      .set({
        status: "complete",
        leaseExpiresAt: null,
        completedAt: now,
        scoringMethod: ranking.scoringMethod,
        scoringVersion:
          ranking.scoringMethod === "hybrid"
            ? DAILY_MATCH_HYBRID_VERSION
            : DAILY_MATCH_RULES_VERSION,
        candidateCount: ranking.candidateCount,
        resultCount,
      })
      .where(eq(matchRuns.id, run.id));
    return { matchRunId: run.id, status: "complete" };
  });
}

async function failRun(db: Database, run: ClaimedRun, now: Date) {
  await db
    .update(matchRuns)
    .set({
      status: "failed",
      errorCode: MATCHING_FAILED,
      leaseExpiresAt: null,
      completedAt: now,
    })
    .where(ownedRun(run));
}

export async function executeDailyMatch(
  deps: ExecuteDailyMatchDeps,
  userId: string,
  runDate: string,
): Promise<ExecuteDailyMatchResult> {
  const { db, now, leaseMs = DAILY_MATCH_LEASE_MS } = deps;
  const profile = await readMatchProfile(db, userId);
  if (!profile) return { matchRunId: null, status: "no_profile" };

  const run = await claimRun(db, profile, runDate, now(), leaseMs);
  if (!run) return readRun(db, userId, runDate);

  try {
    const ranking = await rank(deps, profile, runDate);
    return await finishRun(db, run, profile, runDate, ranking, now());
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "daily_match_failed",
        matchRunId: run.id,
        errorClass: error instanceof Error ? error.name : typeof error,
      }),
    );
    await failRun(db, run, now());
    return { matchRunId: run.id, status: "failed" };
  }
}
