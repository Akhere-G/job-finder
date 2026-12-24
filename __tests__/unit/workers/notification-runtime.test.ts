// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { SecretReader } from "@/lib/config/load-ssm-secrets";
import { createNotificationRuntimeLoader } from "@/workers/runtime/notification-runtime";

const PREFIX = "/buzzscout/production/notification";
const SECRETS = {
  DATABASE_URL: "postgresql://worker:pw@localhost:5432/buzzscout",
  RESEND_API_KEY: "re_fake_key_9d2f71c4",
  EMAIL_FROM: "BuzzScout <hello@buzzscout.example>",
  UNSUBSCRIBE_SECRET: "u".repeat(40),
  APP_URL: "https://buzzscout.example",
};

function readerWith(values: Record<string, string>) {
  const getParameters = vi.fn(async (names: string[]) => {
    const found: Record<string, string> = {};
    for (const name of names) {
      const key = name.slice(PREFIX.length + 1);
      if (values[key] !== undefined) found[name] = values[key];
    }
    return found;
  });
  const reader: SecretReader = { getParameters };
  return { reader, getParameters };
}

function load(values: Record<string, string>) {
  const { reader, getParameters } = readerWith(values);
  return {
    loading: createNotificationRuntimeLoader({
      env: { SSM_PARAMETER_PREFIX: PREFIX },
      secretReader: reader,
    })(),
    getParameters,
  };
}

describe("notification runtime", () => {
  it("reads the database, email and link settings from the worker's own path", async () => {
    const { loading, getParameters } = load(SECRETS);

    const runtime = await loading;

    const requested = getParameters.mock.calls.flatMap(([names]) => names);
    for (const name of Object.keys(SECRETS)) {
      expect(requested).toContain(`${PREFIX}/${name}`);
    }
    expect(runtime.links).toEqual({
      appUrl: SECRETS.APP_URL,
      unsubscribeSecret: SECRETS.UNSUBSCRIBE_SECRET,
    });
    expect(typeof runtime.emailSender.deliver).toBe("function");
    await runtime.db.$client.end();
  });

  it.each([
    [
      "an app URL that is not https",
      { APP_URL: "http://buzzscout.example" },
      "APP_URL",
    ],
    [
      "a short unsubscribe secret",
      { UNSUBSCRIBE_SECRET: "short" },
      "UNSUBSCRIBE_SECRET",
    ],
  ])("refuses %s", async (_case, override, key) => {
    const { loading } = load({ ...SECRETS, ...override });

    await expect(loading).rejects.toThrow(key);
  });
});
