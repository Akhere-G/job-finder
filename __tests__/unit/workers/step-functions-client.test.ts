// @vitest-environment node
import { SFNClient } from "@aws-sdk/client-sfn";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStepFunctionsClient } from "@/workers/start-daily-workflow";

const REQUEST_TIMEOUT_MS = 10_000;
const MAX_ATTEMPTS = 3;

const handlerShape = z.object({ configProvider: z.unknown() });
const handlerSettingsShape = z.object({ requestTimeout: z.number() });

async function configuredRequestTimeout(client: SFNClient): Promise<number> {
  const { configProvider } = handlerShape.parse(client.config.requestHandler);
  return handlerSettingsShape.parse(await configProvider).requestTimeout;
}

describe("createStepFunctionsClient", () => {
  it("builds a Step Functions client", () => {
    expect(createStepFunctionsClient()).toBeInstanceOf(SFNClient);
  });

  it("gives every request ten seconds before it is abandoned", async () => {
    const client = createStepFunctionsClient();

    await expect(configuredRequestTimeout(client)).resolves.toBe(
      REQUEST_TIMEOUT_MS,
    );
  });

  it("makes at most three attempts per request", async () => {
    const client = createStepFunctionsClient();

    await expect(client.config.maxAttempts()).resolves.toBe(MAX_ATTEMPTS);
  });
});
