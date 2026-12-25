// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { SecretReader } from "@/lib/config/load-ssm-secrets";
import { createWorkerRuntimeLoader } from "@/workers/runtime/worker-runtime";

const PARAMETER_PREFIX = "/buzzscout/production/ingestion";
const POOLED_URL =
  "postgresql://worker:pw@ep-quiet-lake-123456-pooler.eu-west-2.aws.neon.tech/buzzscout";
const DISTINCTIVE_PASSWORD = "pw-9k4m-distinctive-password";
const MAX_POOL_CONNECTIONS_PER_CONTAINER = 2;

function secretReader(
  values: Record<string, string> = {
    [`${PARAMETER_PREFIX}/DATABASE_URL`]: POOLED_URL,
  },
) {
  const getParameters = vi.fn(async (names: string[]) => {
    const found: Record<string, string> = {};
    for (const name of names) {
      const value = values[name];
      if (value !== undefined) found[name] = value;
    }
    return found;
  });
  const reader: SecretReader = { getParameters };
  return { reader, getParameters };
}

function loaderWith(
  reader: SecretReader,
  env: Record<string, string | undefined> = {
    SSM_PARAMETER_PREFIX: PARAMETER_PREFIX,
  },
) {
  return createWorkerRuntimeLoader({ env, secretReader: reader });
}

describe("worker runtime", () => {
  it("builds a small database pool on the pooled connection string read from the worker's own SSM path", async () => {
    const { reader, getParameters } = secretReader();

    const runtime = await loaderWith(reader)();

    expect(getParameters.mock.calls[0][0]).toContain(
      `${PARAMETER_PREFIX}/DATABASE_URL`,
    );
    const pool = runtime.db.$client;
    expect(pool.options.connectionString).toBe(POOLED_URL);
    expect(pool.options.max).toBeGreaterThanOrEqual(1);
    expect(pool.options.max).toBeLessThanOrEqual(
      MAX_POOL_CONNECTIONS_PER_CONTAINER,
    );
    await pool.end();
  });

  it("provides the provider adapters, an embedder and a real clock", async () => {
    const { reader } = secretReader();

    const runtime = await loaderWith(reader)();

    expect(Object.keys(runtime.adapters).toSorted()).toEqual([
      "ashby",
      "greenhouse",
      "lever",
    ]);
    expect(typeof runtime.embedder.embed).toBe("function");
    expect(runtime.now()).toBeInstanceOf(Date);
    await runtime.db.$client.end();
  });

  it("ranks search runs with the paced embedder when no scoring method is set", async () => {
    const { reader } = secretReader();

    const runtime = await loaderWith(reader)();

    expect(runtime.matchingEmbedder).toBe(runtime.embedder);
    await runtime.db.$client.end();
  });

  it("ranks search runs by rules only when the scoring method is rules, keeping the job embedder", async () => {
    const { reader } = secretReader();

    const runtime = await loaderWith(reader, {
      SSM_PARAMETER_PREFIX: PARAMETER_PREFIX,
      MATCHING_SCORING_METHOD: "rules",
    })();

    expect(runtime.matchingEmbedder).toBeUndefined();
    expect(typeof runtime.embedder.embed).toBe("function");
    await runtime.db.$client.end();
  });

  it("extracts job insights with Nova Micro unless the switch says rules", async () => {
    const { reader } = secretReader();

    const byDefault = await loaderWith(reader)();
    const rulesOnly = await loaderWith(reader, {
      SSM_PARAMETER_PREFIX: PARAMETER_PREFIX,
      JOB_INSIGHTS_MODEL: "rules",
    })();

    expect(typeof byDefault.insightModel?.submit).toBe("function");
    expect(rulesOnly.insightModel).toBeUndefined();
    await byDefault.db.$client.end();
    await rulesOnly.db.$client.end();
  });

  it("refuses an unknown insight model before reading secrets", async () => {
    const { reader, getParameters } = secretReader();

    await expect(
      loaderWith(reader, {
        SSM_PARAMETER_PREFIX: PARAMETER_PREFIX,
        JOB_INSIGHTS_MODEL: "claude",
      })(),
    ).rejects.toThrow(/JOB_INSIGHTS_MODEL/);

    expect(getParameters).not.toHaveBeenCalled();
  });

  it("refuses an unknown scoring method before reading secrets", async () => {
    const { reader, getParameters } = secretReader();

    await expect(
      loaderWith(reader, {
        SSM_PARAMETER_PREFIX: PARAMETER_PREFIX,
        MATCHING_SCORING_METHOD: "Hybrid",
      })(),
    ).rejects.toThrow(/MATCHING_SCORING_METHOD/);

    expect(getParameters).not.toHaveBeenCalled();
  });

  it("loads secrets once and reuses the runtime across invocations", async () => {
    const { reader, getParameters } = secretReader();
    const load = loaderWith(reader);

    const first = await load();
    const second = await load();

    expect(second).toBe(first);
    expect(getParameters).toHaveBeenCalledTimes(1);
    await first.db.$client.end();
  });

  it("shares one load between invocations that start together", async () => {
    const { reader, getParameters } = secretReader();
    const load = loaderWith(reader);

    const [first, second] = await Promise.all([load(), load()]);

    expect(second).toBe(first);
    expect(getParameters).toHaveBeenCalledTimes(1);
    await first.db.$client.end();
  });

  it("does not cache a failed load so the next invocation can recover", async () => {
    const { reader } = secretReader();
    let calls = 0;
    const flaky: SecretReader = {
      getParameters: async (names) => {
        calls += 1;
        if (calls === 1) throw new Error("SSM unavailable");
        return reader.getParameters(names);
      },
    };
    const load = loaderWith(flaky);

    await expect(load()).rejects.toThrow("SSM unavailable");
    const runtime = await load();

    expect(runtime.db.$client.options.connectionString).toBe(POOLED_URL);
    await runtime.db.$client.end();
  });

  it("fails clearly when the parameter prefix is not configured", async () => {
    const { reader, getParameters } = secretReader();

    await expect(loaderWith(reader, {})()).rejects.toThrow(
      /SSM_PARAMETER_PREFIX/,
    );

    expect(getParameters).not.toHaveBeenCalled();
  });

  it("fails naming the missing secret when SSM has no database URL", async () => {
    const { reader } = secretReader({});

    await expect(loaderWith(reader)()).rejects.toThrow(/DATABASE_URL/);
  });

  it("fails without echoing a secret value that does not pass validation", async () => {
    const { reader } = secretReader({
      [`${PARAMETER_PREFIX}/DATABASE_URL`]: `mysql://worker:${DISTINCTIVE_PASSWORD}@example.test/db`,
    });

    const failure = await loaderWith(reader)().then(
      () => undefined,
      (error: unknown) => error,
    );

    expect(failure).toBeInstanceOf(Error);
    const message = failure instanceof Error ? failure.message : "";
    expect(message).not.toContain(DISTINCTIVE_PASSWORD);
  });

  it("refuses a direct Neon connection string", async () => {
    const { reader } = secretReader({
      [`${PARAMETER_PREFIX}/DATABASE_URL`]:
        "postgresql://worker:pw@ep-quiet-lake-123456.eu-west-2.aws.neon.tech/buzzscout",
    });

    await expect(loaderWith(reader)()).rejects.toThrow(/pooled/i);
  });
});
