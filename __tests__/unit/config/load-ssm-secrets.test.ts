import { describe, expect, it, vi } from "vitest";
import {
  loadSsmSecrets,
  type SecretReader,
} from "@/lib/config/load-ssm-secrets";

const PREFIX = "/buzzscout/production/ingestion";
const DATABASE_URL_VALUE =
  "postgresql://worker:pw-7f3a-distinctive@ep-example-pooler.eu-west-2.aws.neon.tech/buzzscout";
const SSM_MAX_NAMES_PER_REQUEST = 10;

function readerReturning(
  values: Record<string, string>,
): SecretReader & { getParameters: ReturnType<typeof vi.fn> } {
  return {
    getParameters: vi.fn(async (names: string[]) => {
      const found: Record<string, string> = {};
      for (const name of names) {
        const value = values[name];
        if (value !== undefined) found[name] = value;
      }
      return found;
    }),
  };
}

describe("loadSsmSecrets", () => {
  it("reads each name under the prefix and returns the values by short name", async () => {
    const reader = readerReturning({
      [`${PREFIX}/DATABASE_URL`]: DATABASE_URL_VALUE,
      [`${PREFIX}/OTHER_SETTING`]: "other-value",
    });

    const secrets = await loadSsmSecrets(reader, {
      prefix: PREFIX,
      names: ["DATABASE_URL", "OTHER_SETTING"],
    });

    expect(secrets).toEqual({
      DATABASE_URL: DATABASE_URL_VALUE,
      OTHER_SETTING: "other-value",
    });
    expect(reader.getParameters).toHaveBeenCalledTimes(1);
    expect(reader.getParameters.mock.calls[0][0].toSorted()).toEqual([
      `${PREFIX}/DATABASE_URL`,
      `${PREFIX}/OTHER_SETTING`,
    ]);
  });

  it("treats a prefix with a trailing slash the same as one without", async () => {
    const reader = readerReturning({
      [`${PREFIX}/DATABASE_URL`]: DATABASE_URL_VALUE,
    });

    const secrets = await loadSsmSecrets(reader, {
      prefix: `${PREFIX}/`,
      names: ["DATABASE_URL"],
    });

    expect(secrets).toEqual({ DATABASE_URL: DATABASE_URL_VALUE });
    expect(reader.getParameters).toHaveBeenCalledWith([
      `${PREFIX}/DATABASE_URL`,
    ]);
  });

  it("rejects a prefix that is not an absolute parameter path before reading anything", async () => {
    const reader = readerReturning({});

    await expect(
      loadSsmSecrets(reader, {
        prefix: "buzzscout/production/ingestion",
        names: ["DATABASE_URL"],
      }),
    ).rejects.toThrow();

    expect(reader.getParameters).not.toHaveBeenCalled();
  });

  it("fails naming only the missing names and never a value", async () => {
    const reader = readerReturning({
      [`${PREFIX}/DATABASE_URL`]: DATABASE_URL_VALUE,
    });

    const failure = await loadSsmSecrets(reader, {
      prefix: PREFIX,
      names: ["DATABASE_URL", "FIRST_MISSING", "SECOND_MISSING"],
    }).then(
      () => undefined,
      (error: unknown) => error,
    );

    expect(failure).toBeInstanceOf(Error);
    const message = failure instanceof Error ? failure.message : "";
    expect(message).toContain("FIRST_MISSING");
    expect(message).toContain("SECOND_MISSING");
    expect(message).not.toContain("DATABASE_URL");
    expect(message).not.toContain("pw-7f3a-distinctive");
  });

  it("treats an empty value as missing", async () => {
    const reader = readerReturning({ [`${PREFIX}/DATABASE_URL`]: "" });

    await expect(
      loadSsmSecrets(reader, { prefix: PREFIX, names: ["DATABASE_URL"] }),
    ).rejects.toThrow(/DATABASE_URL/);
  });

  it("returns only the requested names even when the reader returns more", async () => {
    const reader: SecretReader = {
      getParameters: async () => ({
        [`${PREFIX}/DATABASE_URL`]: DATABASE_URL_VALUE,
        [`${PREFIX}/UNREQUESTED`]: "unrequested-value",
      }),
    };

    const secrets = await loadSsmSecrets(reader, {
      prefix: PREFIX,
      names: ["DATABASE_URL"],
    });

    expect(secrets).toEqual({ DATABASE_URL: DATABASE_URL_VALUE });
  });

  it("splits a long list into requests of at most ten names and merges the answers", async () => {
    const names: string[] = [];
    const values: Record<string, string> = {};
    for (let index = 0; index < 12; index += 1) {
      names.push(`SETTING_${index}`);
      values[`${PREFIX}/SETTING_${index}`] = `value-${index}`;
    }
    const reader = readerReturning(values);

    const secrets = await loadSsmSecrets(reader, { prefix: PREFIX, names });

    expect(Object.keys(secrets).toSorted()).toEqual(names.toSorted());
    expect(secrets.SETTING_11).toBe("value-11");
    expect(reader.getParameters.mock.calls.length).toBeGreaterThanOrEqual(2);
    for (const [requested] of reader.getParameters.mock.calls) {
      expect(requested.length).toBeLessThanOrEqual(SSM_MAX_NAMES_PER_REQUEST);
    }
  });
});
