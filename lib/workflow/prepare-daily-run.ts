import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { providerEnum } from "@/db/enums";
import { employerBoards } from "@/db/employer-schema";
import { profiles } from "@/db/profile-schema";
import type { Database } from "@/db/types";
import { runDateSchema } from "./workflow-input";

type Provider = (typeof providerEnum.enumValues)[number];

export type PrepareDailyRunDeps = {
  db: Database;
  now: () => Date;
};

export type PrepareDailyRunResult = {
  runDate: string;
  boardIdsByProvider: Record<Provider, string[]>;
  userIds: string[];
};

const inputSchema = z.object({ runDate: runDateSchema });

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

async function readProfileUserIds(db: Database): Promise<string[]> {
  const rows = await db
    .select({ userId: profiles.userId })
    .from(profiles)
    .orderBy(asc(profiles.userId));
  return rows.map(({ userId }) => userId);
}

export async function prepareDailyRun(
  { db }: PrepareDailyRunDeps,
  input: unknown,
): Promise<PrepareDailyRunResult> {
  const { runDate } = inputSchema.parse(input);

  return {
    runDate,
    boardIdsByProvider: await readBoardIdsByProvider(db),
    userIds: await readProfileUserIds(db),
  };
}
