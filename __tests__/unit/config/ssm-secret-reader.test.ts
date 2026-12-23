// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createSsmSecretReader } from "@/lib/config/ssm-secret-reader";
import {
  createFakeBedrockHttp,
  FAKE_CREDENTIALS,
  jsonReply,
} from "../embeddings/fake-bedrock-http";

const DATABASE_URL_NAME = "/buzzscout/production/ingestion/DATABASE_URL";
const MISSING_NAME = "/buzzscout/production/ingestion/MISSING";
const DATABASE_URL_VALUE =
  "postgresql://worker:pw@ep-example-pooler.eu-west-2.aws.neon.tech/buzzscout";

function parsedBody(body: string): unknown {
  return JSON.parse(body);
}

describe("createSsmSecretReader", () => {
  it("asks SSM in eu-west-2 for decrypted values and returns them by full parameter name", async () => {
    const http = createFakeBedrockHttp(() =>
      jsonReply(200, {
        Parameters: [
          {
            Name: DATABASE_URL_NAME,
            Type: "SecureString",
            Value: DATABASE_URL_VALUE,
          },
        ],
        InvalidParameters: [],
      }),
    );
    const reader = createSsmSecretReader({
      requestHandler: http.requestHandler,
      credentials: FAKE_CREDENTIALS,
    });

    const values = await reader.getParameters([DATABASE_URL_NAME]);

    expect(values).toEqual({ [DATABASE_URL_NAME]: DATABASE_URL_VALUE });
    expect(http.requests).toHaveLength(1);
    expect(http.requests[0].hostname).toBe("ssm.eu-west-2.amazonaws.com");
    expect(http.requests[0].headers["x-amz-target"]).toBe(
      "AmazonSSM.GetParameters",
    );
    expect(parsedBody(http.requests[0].body)).toEqual({
      Names: [DATABASE_URL_NAME],
      WithDecryption: true,
    });
  });

  it("leaves out parameters that SSM reports as invalid", async () => {
    const http = createFakeBedrockHttp(() =>
      jsonReply(200, {
        Parameters: [
          {
            Name: DATABASE_URL_NAME,
            Type: "SecureString",
            Value: DATABASE_URL_VALUE,
          },
        ],
        InvalidParameters: [MISSING_NAME],
      }),
    );
    const reader = createSsmSecretReader({
      requestHandler: http.requestHandler,
      credentials: FAKE_CREDENTIALS,
    });

    const values = await reader.getParameters([
      DATABASE_URL_NAME,
      MISSING_NAME,
    ]);

    expect(Object.keys(values)).toEqual([DATABASE_URL_NAME]);
  });

  it("rejects when SSM refuses the request instead of returning an empty answer", async () => {
    const http = createFakeBedrockHttp(() =>
      jsonReply(
        400,
        { message: "User is not authorized to perform ssm:GetParameters" },
        "AccessDeniedException",
      ),
    );
    const reader = createSsmSecretReader({
      requestHandler: http.requestHandler,
      credentials: FAKE_CREDENTIALS,
    });

    await expect(reader.getParameters([DATABASE_URL_NAME])).rejects.toThrow();
  });
});
