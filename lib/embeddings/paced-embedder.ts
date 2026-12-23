import type { Embedder } from "./bedrock-embedder";
import { EMBEDDING_REQUEST_INTERVAL_MS } from "./embedding-model";
import { EmbeddingProviderError } from "./embedding-provider-error";

export type PacedEmbedderOptions = {
  intervalMs?: number;
  now?: () => number;
  sleep?: (milliseconds: number) => Promise<void>;
};

function sleepFor(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export function createPacedEmbedder(
  embedder: Embedder,
  {
    intervalMs = EMBEDDING_REQUEST_INTERVAL_MS,
    now = Date.now,
    sleep = sleepFor,
  }: PacedEmbedderOptions = {},
): Embedder {
  let nextStartAt = 0;

  async function embedOne(text: string): Promise<number[]> {
    const startAt = Math.max(now(), nextStartAt);
    nextStartAt = startAt + intervalMs;
    const waitMs = startAt - now();
    if (waitMs > 0) await sleep(waitMs);
    const [vector] = await embedder.embed([text]);
    if (!vector) throw new EmbeddingProviderError("invalid_response");
    return vector;
  }

  async function embed(texts: string[]): Promise<number[][]> {
    const vectors: number[][] = [];
    for (const text of texts) vectors.push(await embedOne(text));
    return vectors;
  }

  return { embed };
}
