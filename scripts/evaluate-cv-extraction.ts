import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createBedrockCvClient } from "../lib/cv/bedrock-cv-client";
import { CvExtractionError } from "../lib/cv/cv-extraction-error";
import { extractCvSuggestion } from "../lib/cv/extract-cv-suggestion";
import { readCvText } from "../lib/cv/read-cv-file";
import {
  cvLabelSetSchema,
  scoreCvSuggestion,
  summariseCvScores,
  UNREAD_CV_SCORE,
  type CvScore,
} from "../lib/evaluation/score-cv-suggestion";

const LABELS_FILE = "labels.json";
const TOKENS_PER_MILLION = 1_000_000;
const COST_DECIMALS = 5;
const PERCENT = 100;
const MODEL_FLAG = "--model";
const USAGE_MESSAGE =
  "Usage: npm run evaluate:cv -- <folder holding labels.json and the CV files> [--model <in-region model ID>]";

function parseArgs(args: string[]): { folder: string; modelId?: string } {
  const modelIndex = args.indexOf(MODEL_FLAG);
  const modelId = modelIndex === -1 ? undefined : args[modelIndex + 1];
  if (modelIndex !== -1 && !modelId) throw new Error(USAGE_MESSAGE);
  const flagged = modelIndex === -1 ? [] : [modelIndex, modelIndex + 1];
  const folder = args.find(
    (arg, index) => !flagged.includes(index) && !arg.startsWith("--"),
  );
  if (!folder) throw new Error(USAGE_MESSAGE);
  return { folder, modelId };
}

function pricePerMillion(name: string): number | null {
  const value = process.env[name];
  if (value === undefined) return null;
  const price = Number(value);
  if (!Number.isFinite(price) || price < 0) {
    throw new Error(`${name} must be a non-negative number.`);
  }
  return price;
}

function costOf(
  usage: { inputTokens: number; outputTokens: number },
  inputPrice: number | null,
  outputPrice: number | null,
): string {
  if (inputPrice === null || outputPrice === null) return "n/a";
  const dollars =
    (usage.inputTokens * inputPrice + usage.outputTokens * outputPrice) /
    TOKENS_PER_MILLION;
  return `$${dollars.toFixed(COST_DECIMALS)}`;
}

async function main(): Promise<void> {
  const { folder, modelId } = parseArgs(process.argv.slice(2));

  const labels = cvLabelSetSchema.parse(
    JSON.parse(await readFile(join(folder, LABELS_FILE), "utf8")),
  );
  const inputPrice = pricePerMillion("CV_EVAL_INPUT_USD_PER_MTOK");
  const outputPrice = pricePerMillion("CV_EVAL_OUTPUT_USD_PER_MTOK");
  const client = createBedrockCvClient({ modelId });
  const scores: CvScore[] = [];

  for (const label of labels) {
    const bytes = new Uint8Array(await readFile(join(folder, label.file)));
    const text = await readCvText(bytes);
    if (!text.ok) {
      console.log(`${label.file}: not read (${text.code})`);
      scores.push(UNREAD_CV_SCORE);
      continue;
    }

    const started = performance.now();
    try {
      const { suggestion, usage } = await extractCvSuggestion(
        text.text,
        [],
        client,
      );
      const score = scoreCvSuggestion(suggestion, label);
      scores.push(score);
      console.log(
        JSON.stringify({
          file: label.file,
          ...score,
          inputTokens: usage.inputTokens,
          outputTokens: usage.outputTokens,
          cost: costOf(usage, inputPrice, outputPrice),
          latencyMs: Math.round(performance.now() - started),
          suggestion,
        }),
      );
    } catch (error) {
      const code = error instanceof CvExtractionError ? error.code : "unknown";
      console.log(`${label.file}: extraction failed (${code})`);
      scores.push(UNREAD_CV_SCORE);
    }
  }

  const { usefulShare, meetsBar } = summariseCvScores(scores);
  console.log(
    `${modelId ?? "default model"}: useful for ${Math.round(usefulShare * PERCENT)}% of ${scores.length} CVs (bar 80%): ${meetsBar ? "met" : "not met"}`,
  );
  if (!meetsBar) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
