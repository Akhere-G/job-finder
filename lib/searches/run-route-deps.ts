import "server-only";
import { checkRunNowLimit } from "@/lib/rate-limit";
import { creationRouteDeps } from "./creation-route-deps";
import type { RunRouteDeps } from "./run-routes";

export const runRouteDeps: RunRouteDeps = {
  ...creationRouteDeps,
  checkRunNowLimit,
};
