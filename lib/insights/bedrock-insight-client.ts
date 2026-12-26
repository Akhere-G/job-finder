import {
  BedrockRuntimeClient,
  BedrockRuntimeServiceException,
  ConverseCommand,
  type BedrockRuntimeClientConfig,
  type ConverseCommandOutput,
  type ToolInputSchema,
} from "@aws-sdk/client-bedrock-runtime";
import {
  InsightModelError,
  type InsightModelErrorCode,
} from "./insight-model-error";
import { INSIGHT_TOOL_INPUT_SCHEMA } from "./insight-model-schema";
import {
  INSIGHT_MODEL_ID,
  INSIGHT_MODEL_MAX_ATTEMPTS,
  INSIGHT_MODEL_MAX_TOKENS,
  INSIGHT_MODEL_REGION,
  INSIGHT_MODEL_TEMPERATURE,
  INSIGHT_MODEL_TIMEOUT_MS,
  INSIGHT_TOOL_NAME,
} from "./insight-model";

const HTTP_REQUEST_TIMEOUT = 408;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_SERVER_ERROR_MIN = 500;
const HTTP_CLIENT_ERROR_MIN = 400;
const THROTTLING_ERROR_NAME = "ThrottlingException";
const MODEL_TIMEOUT_ERROR_NAME = "ModelTimeoutException";
const MODEL_ERROR_NAME = "ModelErrorException";
const TOOL_USE_STOP_REASON = "tool_use";
const TOOL_DESCRIPTION = "Submit what the job advert asks of candidates.";
const TOOL_INPUT_JSON: ToolInputSchema.JsonMember["json"] = JSON.parse(
  JSON.stringify(INSIGHT_TOOL_INPUT_SCHEMA),
);

export type InsightPrompt = { system: string; user: string };

export type InsightModelClient = {
  submit(prompt: InsightPrompt): Promise<unknown>;
};

export type BedrockInsightClientOptions = Pick<
  BedrockRuntimeClientConfig,
  "requestHandler" | "credentials"
>;

function codeForStatus(
  status: number,
  errorName: string,
): InsightModelErrorCode {
  if (
    status === HTTP_TOO_MANY_REQUESTS ||
    errorName === THROTTLING_ERROR_NAME
  ) {
    return "throttled";
  }
  if (errorName === MODEL_ERROR_NAME) return "invalid_output";
  if (
    status === HTTP_REQUEST_TIMEOUT ||
    errorName === MODEL_TIMEOUT_ERROR_NAME
  ) {
    return "timeout";
  }
  if (status >= HTTP_SERVER_ERROR_MIN) return "unavailable";
  if (status >= HTTP_CLIENT_ERROR_MIN) return "rejected";
  return "unavailable";
}

function providerFailure(error: unknown): InsightModelError {
  if (error instanceof BedrockRuntimeServiceException) {
    const httpStatus = error.$metadata.httpStatusCode;
    return new InsightModelError(codeForStatus(httpStatus ?? 0, error.name), {
      httpStatus,
      providerErrorName: error.name,
    });
  }
  return new InsightModelError("unavailable", {
    providerErrorName: error instanceof Error ? error.name : undefined,
  });
}

function toolInputOf(output: ConverseCommandOutput): unknown {
  if (output.stopReason !== TOOL_USE_STOP_REASON) {
    throw new InsightModelError("invalid_output");
  }
  for (const block of output.output?.message?.content ?? []) {
    if (block.toolUse?.name === INSIGHT_TOOL_NAME) return block.toolUse.input;
  }
  throw new InsightModelError("invalid_output");
}

export function createBedrockInsightClient(
  options: BedrockInsightClientOptions = {},
): InsightModelClient {
  const client = new BedrockRuntimeClient({
    ...options,
    region: INSIGHT_MODEL_REGION,
    maxAttempts: INSIGHT_MODEL_MAX_ATTEMPTS,
  });

  async function converse(
    prompt: InsightPrompt,
  ): Promise<ConverseCommandOutput> {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, INSIGHT_MODEL_TIMEOUT_MS);
    try {
      return await client.send(
        new ConverseCommand({
          modelId: INSIGHT_MODEL_ID,
          system: [{ text: prompt.system }],
          messages: [{ role: "user", content: [{ text: prompt.user }] }],
          inferenceConfig: {
            maxTokens: INSIGHT_MODEL_MAX_TOKENS,
            temperature: INSIGHT_MODEL_TEMPERATURE,
          },
          toolConfig: {
            tools: [
              {
                toolSpec: {
                  name: INSIGHT_TOOL_NAME,
                  description: TOOL_DESCRIPTION,
                  inputSchema: { json: TOOL_INPUT_JSON },
                },
              },
            ],
            toolChoice: { tool: { name: INSIGHT_TOOL_NAME } },
          },
        }),
        { abortSignal: controller.signal },
      );
    } catch (error) {
      throw timedOut
        ? new InsightModelError("timeout")
        : providerFailure(error);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async submit(prompt) {
      return toolInputOf(await converse(prompt));
    },
  };
}
