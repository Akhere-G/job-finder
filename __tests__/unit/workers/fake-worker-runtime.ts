import { drizzle } from "drizzle-orm/node-postgres";
import { relations } from "@/db/schema";
import { boardAdapters } from "@/lib/ats/board-adapters";
import type { WorkerRuntime } from "@/workers/runtime/worker-runtime";

export const FIXED_NOW = new Date("2026-12-23T03:00:00.000Z");

const UNUSED_DATABASE_URL =
  "postgresql://fake:fake@localhost:5432/buzzscout_test";

export function createFakeRuntime(
  overrides: Partial<WorkerRuntime> = {},
): WorkerRuntime {
  return {
    db: drizzle({
      connection: { connectionString: UNUSED_DATABASE_URL },
      relations,
    }),
    adapters: boardAdapters,
    embedder: { embed: async () => [] },
    matchingEmbedder: { embed: async () => [] },
    insightModel: undefined,
    now: () => FIXED_NOW,
    ...overrides,
  };
}

type LogEntry = {
  level: "info" | "error";
  event: string;
  details: unknown;
};

export function createFakeLogger() {
  const entries: LogEntry[] = [];
  return {
    logger: {
      info(event: string, details?: Record<string, string | number | boolean>) {
        entries.push({ level: "info", event, details });
      },
      error(
        event: string,
        details?: Record<string, string | number | boolean>,
      ) {
        entries.push({ level: "error", event, details });
      },
    },
    entries,
    logged: () => JSON.stringify(entries),
  };
}

export const SCHEDULER_EVENT = {
  version: "0",
  "detail-type": "Scheduled Event",
  source: "aws.scheduler",
  time: "2026-12-23T03:00:00Z",
  detail: {},
};
