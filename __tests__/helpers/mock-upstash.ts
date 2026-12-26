import type { Mock } from "vitest";

const MINUTE_MS = 60_000;
const FIFTEEN_MINUTES_MS = 15 * MINUTE_MS;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export function mockUpstash(
  fetchUpstash: Mock<typeof fetch>,
  upstashUrl: string,
): Map<string, number> {
  const counters = new Map<string, number>();

  function respond(command: unknown) {
    if (!Array.isArray(command)) throw new Error("Expected a Redis command");
    const [operation, , keyCount, key, limit, window, increment] = command;
    if (
      !["eval", "evalsha"].includes(String(operation).toLowerCase()) ||
      Number(keyCount) !== 1 ||
      typeof key !== "string" ||
      ![MINUTE_MS, FIFTEEN_MINUTES_MS, HOUR_MS, DAY_MS].includes(Number(window))
    ) {
      throw new Error("Expected a fixed-window Redis counter");
    }
    const count = (counters.get(key) ?? 0) + Number(increment);
    counters.set(key, count);
    return { result: [count, Number(limit)] };
  }

  fetchUpstash.mockImplementation(async (url, init) => {
    const body = init?.body;
    if (!String(url).startsWith(upstashUrl) || typeof body !== "string") {
      throw new Error("Expected an Upstash REST request");
    }
    const commands: unknown = JSON.parse(body);
    if (!Array.isArray(commands)) throw new Error("Expected a Redis payload");
    return Response.json(
      Array.isArray(commands[0]) ? commands.map(respond) : respond(commands),
    );
  });
  return counters;
}
