import { describe, expect, it } from "vitest";
import type { Embedder } from "@/lib/embeddings/bedrock-embedder";
import { EMBEDDING_REQUEST_INTERVAL_MS } from "@/lib/embeddings/embedding-model";
import { EmbeddingProviderError } from "@/lib/embeddings/embedding-provider-error";
import { createPacedEmbedder } from "@/lib/embeddings/paced-embedder";

const INTERVAL_MS = 1000;
const REQUEST_DURATION_MS = 200;
const MS_PER_MINUTE = 60_000;
const ACCOUNT_REQUESTS_PER_MINUTE_QUOTA = 60;
const FAILING_TEXT = "bad";

type RecordedCall = { texts: string[]; startedAt: number };

function createClock() {
  let current = 0;
  return {
    now: () => current,
    advance: (milliseconds: number) => {
      current += milliseconds;
    },
    sleep: async (milliseconds: number) => {
      current += milliseconds;
    },
  };
}

function createRecordingEmbedder(clock: ReturnType<typeof createClock>) {
  const calls: RecordedCall[] = [];
  const embedder: Embedder = {
    async embed(texts) {
      calls.push({ texts, startedAt: clock.now() });
      clock.advance(REQUEST_DURATION_MS);
      if (texts.includes(FAILING_TEXT)) {
        throw new EmbeddingProviderError("throttled");
      }
      return texts.map((text) => [text.length]);
    },
  };
  return { embedder, calls };
}

function setUp(intervalMs?: number) {
  const clock = createClock();
  const { embedder, calls } = createRecordingEmbedder(clock);
  const paced = createPacedEmbedder(embedder, {
    intervalMs,
    now: clock.now,
    sleep: clock.sleep,
  });
  return { paced, calls };
}

describe("createPacedEmbedder", () => {
  it("sends one request per text in order and returns the vectors in input order", async () => {
    const { paced, calls } = setUp(INTERVAL_MS);

    const vectors = await paced.embed(["a", "bb", "ccc"]);

    expect(calls.map((call) => call.texts)).toEqual([["a"], ["bb"], ["ccc"]]);
    expect(vectors).toEqual([[1], [2], [3]]);
  });

  it("starts the first request at once and later ones at least one interval apart", async () => {
    const { paced, calls } = setUp(INTERVAL_MS);

    await paced.embed(["a", "b", "c"]);

    const starts = calls.map((call) => call.startedAt);
    expect(starts[0]).toBe(0);
    expect(starts[1] - starts[0]).toBeGreaterThanOrEqual(INTERVAL_MS);
    expect(starts[2] - starts[1]).toBeGreaterThanOrEqual(INTERVAL_MS);
  });

  it("keeps the spacing between separate embed calls", async () => {
    const { paced, calls } = setUp(INTERVAL_MS);

    await paced.embed(["a"]);
    await paced.embed(["b"]);

    expect(calls[1].startedAt - calls[0].startedAt).toBeGreaterThanOrEqual(
      INTERVAL_MS,
    );
  });

  it("stops at the first failure without sending the remaining texts", async () => {
    const { paced, calls } = setUp(INTERVAL_MS);

    await expect(paced.embed(["a", FAILING_TEXT, "c"])).rejects.toBeInstanceOf(
      EmbeddingProviderError,
    );

    expect(calls).toHaveLength(2);
  });

  it("sends nothing for an empty list", async () => {
    const { paced, calls } = setUp(INTERVAL_MS);

    expect(await paced.embed([])).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it("by default stays within the account's requests per minute quota", async () => {
    const { paced, calls } = setUp();

    await paced.embed(["a", "b", "c"]);

    expect(MS_PER_MINUTE / EMBEDDING_REQUEST_INTERVAL_MS).toBeLessThanOrEqual(
      ACCOUNT_REQUESTS_PER_MINUTE_QUOTA,
    );
    expect(calls[1].startedAt - calls[0].startedAt).toBeGreaterThanOrEqual(
      EMBEDDING_REQUEST_INTERVAL_MS,
    );
  });
});
