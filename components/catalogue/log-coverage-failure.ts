import { errorName } from "@/lib/auth/log";

export function logCoverageFailure(error: unknown): void {
  console.error(
    JSON.stringify({ code: "COVERAGE_UNAVAILABLE", error: errorName(error) }),
  );
}
