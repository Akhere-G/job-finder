import "server-only";
import { after } from "next/server";
import { db } from "@/db/client";
import { errorName } from "@/lib/auth/log";
import { config } from "@/lib/config";
import { executeSearchRun } from "@/lib/matching/execute-search-run";
import { createFederatedSearchRunQueue } from "@/lib/queues/search-run-queue";
import type { DispatchSearchRun } from "./creation-route";

const IN_PROCESS_FAILURE = "SEARCH_RUN_IN_PROCESS_FAILED";

const runInBackground: DispatchSearchRun = async (searchRunId) => {
  after(async () => {
    try {
      await executeSearchRun({ db, now: () => new Date() }, searchRunId);
    } catch (error) {
      console.error(
        JSON.stringify({
          code: IN_PROCESS_FAILURE,
          searchRunId,
          error: errorName(error),
        }),
      );
    }
  });
};

function createDispatcher(): DispatchSearchRun {
  const queueUrl = config.SEARCH_RUN_QUEUE_URL;
  const roleArn = config.SEARCH_RUN_DISPATCH_ROLE_ARN;
  if (!queueUrl || !roleArn) return runInBackground;
  return createFederatedSearchRunQueue({ queueUrl, roleArn }).dispatchSearchRun;
}

export const dispatchSearchRun = createDispatcher();
