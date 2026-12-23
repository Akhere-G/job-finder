import { describe, expect, it } from "vitest";
import { EMBEDDING_DIMENSIONS } from "@/lib/embeddings/embedding-model";
import { createHashingEmbedder } from "@/lib/evaluation/hashing-embedder";

const BASE_TEXT = "backend engineer building payment apis in typescript";
const SHARED_WORDS_TEXT = "backend engineer working on apis for a bank";
const UNRELATED_TEXT = "pastry chef baking sourdough bread every morning";

function dot(a: number[], b: number[]): number {
  let sum = 0;
  for (let index = 0; index < a.length; index++) sum += a[index] * b[index];
  return sum;
}

describe("createHashingEmbedder", () => {
  it("returns one normalised vector with the model's dimensions per text", async () => {
    const vectors = await createHashingEmbedder().embed([
      BASE_TEXT,
      UNRELATED_TEXT,
    ]);

    expect(vectors).toHaveLength(2);
    for (const vector of vectors) {
      expect(vector).toHaveLength(EMBEDDING_DIMENSIONS);
      expect(Math.sqrt(dot(vector, vector))).toBeCloseTo(1);
    }
  });

  it("gives the same vector for the same text, ignoring letter case", async () => {
    const [first] = await createHashingEmbedder().embed([BASE_TEXT]);
    const [second, upperCase] = await createHashingEmbedder().embed([
      BASE_TEXT,
      BASE_TEXT.toUpperCase(),
    ]);

    expect(second).toEqual(first);
    expect(upperCase).toEqual(first);
  });

  it("makes texts that share words more similar than texts that share none", async () => {
    const [base, sharedWords, unrelated] = await createHashingEmbedder().embed([
      BASE_TEXT,
      SHARED_WORDS_TEXT,
      UNRELATED_TEXT,
    ]);

    expect(dot(base, sharedWords)).toBeGreaterThan(dot(base, unrelated));
    expect(dot(base, sharedWords)).toBeGreaterThan(0.1);
  });
});
