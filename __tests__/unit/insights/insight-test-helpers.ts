import { INSIGHT_TOOL_NAME } from "@/lib/insights/insight-model";
import {
  jsonReply,
  type FakeReply,
  type RecordedRequest,
} from "../embeddings/fake-bedrock-http";

export const NOVA_TOOL_INPUT = {
  requiredSkills: ["TypeScript", "k8s", "Synergy"],
  niceToHaveSkills: ["GraphQL", "TypeScript"],
  requirements: ["  Ship features   end to end  ", ""],
  minYearsRequired: 4,
  seniorityHint: "senior",
  responsibilities: ["  Build the checkout  ", "Build the checkout", ""],
  benefits: ["25 days holiday"],
  applicationProcess: [
    "Two interviews",
    "Email jobs@example.com with your CV",
    "Apply at https://example.com/apply",
  ],
  values: ["Customers first"],
};

export function converseReply(
  content: unknown[],
  stopReason = "tool_use",
): FakeReply {
  return jsonReply(200, {
    output: { message: { role: "assistant", content } },
    stopReason,
    usage: { inputTokens: 900, outputTokens: 80, totalTokens: 980 },
    metrics: { latencyMs: 400 },
  });
}

export function toolReply(
  input: unknown = NOVA_TOOL_INPUT,
  name = INSIGHT_TOOL_NAME,
): FakeReply {
  return converseReply([{ toolUse: { toolUseId: "tool-1", name, input } }]);
}

type ConverseBody = {
  modelId?: string;
  system?: { text: string }[];
  messages?: { content: { text: string }[] }[];
  inferenceConfig?: { temperature?: number; maxTokens?: number };
  toolConfig?: { toolChoice?: { tool?: { name?: string } } };
};

export function converseBodyOf(request: RecordedRequest): ConverseBody {
  return JSON.parse(request.body);
}

export function userTextOf(request: RecordedRequest): string {
  return converseBodyOf(request).messages?.[0]?.content[0]?.text ?? "";
}
