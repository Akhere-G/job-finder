import "server-only";
import {
  BedrockRuntimeClient,
  BedrockRuntimeServiceException,
  ConverseCommand,
  type BedrockRuntimeClientConfig,
  type ConverseCommandOutput,
  type ToolInputSchema,
} from "@aws-sdk/client-bedrock-runtime";
import {
  CvExtractionError,
  type CvExtractionErrorCode,
} from "./cv-extraction-error";
import { CV_TOOL_INPUT_SCHEMA } from "./cv-extraction-schema";
import {
  CV_MODEL_ID,
  CV_MODEL_MAX_ATTEMPTS,
  CV_MODEL_MAX_TOKENS,
  CV_MODEL_REGION,
  CV_MODEL_TEMPERATURE,
  CV_MODEL_TIMEOUT_MS,
  CV_TOOL_NAME,
} from "./cv-model";

const HTTP_REQUEST_TIMEOUT = 408;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_SERVER_ERROR_MIN = 500;
const HTTP_CLIENT_ERROR_MIN = 400;
const THROTTLING_ERROR_NAME = "ThrottlingException";
const MODEL_TIMEOUT_ERROR_NAME = "ModelTimeoutException";
const TOOL_USE_STOP_REASON = "tool_use";
const TOOL_DESCRIPTION = "Submit the job-search criteria found in the CV.";
const TOOL_INPUT_JSON: ToolInputSchema.JsonMember["json"] = JSON.parse(
  JSON.stringify(CV_TOOL_INPUT_SCHEMA),
);

export type CvPrompt = { system: string; user: string };

export type CvModelUsage = { inputTokens: number; outputTokens: number };

export type CvModelReply = { input: unknown; usage: CvModelUsage };

export type CvModelClient = {
  submit(prompt: CvPrompt): Promise<CvModelReply>;
};

export type BedrockCvClientOptions = Pick<
  BedrockRuntimeClientConfig,
  "requestHandler" | "credentials"
> & { modelId?: string };

function codeForStatus(
  status: number,
  errorName: string,
): CvExtractionErrorCode {
  if (
    status === HTTP_TOO_MANY_REQUESTS ||
    errorName === THROTTLING_ERROR_NAME
  ) {
    return "throttled";
  }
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

function providerFailure(error: unknown): CvExtractionError {
  if (error instanceof BedrockRuntimeServiceException) {
    const httpStatus = error.$metadata.httpStatusCode;
    return new CvExtractionError(codeForStatus(httpStatus ?? 0, error.name), {
      httpStatus,
      providerErrorName: error.name,
    });
  }
  return new CvExtractionError("unavailable", {
    providerErrorName: error instanceof Error ? error.name : undefined,
  });
}

function toolInputOf(output: ConverseCommandOutput): unknown {
  if (output.stopReason !== TOOL_USE_STOP_REASON) {
    throw new CvExtractionError("invalid_output");
  }
  for (const block of output.output?.message?.content ?? []) {
    if (block.toolUse?.name === CV_TOOL_NAME) return block.toolUse.input;
  }
  throw new CvExtractionError("invalid_output");
}

export function createBedrockCvClient({
  modelId = CV_MODEL_ID,
  ...options
}: BedrockCvClientOptions = {}): CvModelClient {
  const client = new BedrockRuntimeClient({
    ...options,
    region: CV_MODEL_REGION,
    maxAttempts: CV_MODEL_MAX_ATTEMPTS,
  });

  async function converse(prompt: CvPrompt): Promise<ConverseCommandOutput> {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, CV_MODEL_TIMEOUT_MS);
    try {
      return await client.send(
        new ConverseCommand({
          modelId,
          system: [{ text: prompt.system }],
          messages: [{ role: "user", content: [{ text: prompt.user }] }],
          inferenceConfig: {
            maxTokens: CV_MODEL_MAX_TOKENS,
            temperature: CV_MODEL_TEMPERATURE,
          },
          toolConfig: {
            tools: [
              {
                toolSpec: {
                  name: CV_TOOL_NAME,
                  description: TOOL_DESCRIPTION,
                  inputSchema: { json: TOOL_INPUT_JSON },
                },
              },
            ],
            toolChoice: { tool: { name: CV_TOOL_NAME } },
          },
        }),
        { abortSignal: controller.signal },
      );
    } catch (error) {
      throw timedOut
        ? new CvExtractionError("timeout")
        : providerFailure(error);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async submit(prompt) {
      const output = await converse(prompt);
      return {
        input: toolInputOf(output),
        usage: {
          inputTokens: output.usage?.inputTokens ?? 0,
          outputTokens: output.usage?.outputTokens ?? 0,
        },
      };
    },
  };
}
