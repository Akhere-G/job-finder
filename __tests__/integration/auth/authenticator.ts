import { createSessionHelpers } from "../../../lib/auth/create-session-helpers";
import { testDb } from "../db";
import type { AuthHarness } from "./auth-harness";

const REDIRECTED = "redirected";

export function createAuthenticator(harness: AuthHarness, now: () => Date) {
  const tasks: Promise<void>[] = [];

  function as(headers: Headers) {
    return createSessionHelpers({
      auth: harness.auth,
      db: testDb,
      getHeaders: async () => headers,
      redirect: (url: string): never => {
        throw new Error(`${REDIRECTED} to ${url}`);
      },
      runInBackground: (task) => {
        tasks.push(task);
      },
      now,
    }).requireApiUser;
  }

  async function settle() {
    await Promise.allSettled(tasks);
  }

  return { as, settle };
}
