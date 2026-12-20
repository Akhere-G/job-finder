import { inspect } from "node:util";
import { vi } from "vitest";

const LOG_METHODS = ["debug", "info", "log", "warn", "error"] as const;

export function captureLogs(): () => string {
  const calls: unknown[] = [];
  for (const method of LOG_METHODS) {
    vi.spyOn(console, method).mockImplementation((...args) => {
      calls.push(args);
    });
  }
  return () => (calls.length ? inspect(calls, { depth: Infinity }) : "");
}
