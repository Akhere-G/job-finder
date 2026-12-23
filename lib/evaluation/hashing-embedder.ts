import type { Embedder } from "@/lib/embeddings/bedrock-embedder";
import { EMBEDDING_DIMENSIONS } from "@/lib/embeddings/embedding-model";

const WORD_PATTERN = /[\p{L}\p{N}]+/gu;
const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

function hashWord(word: string): number {
  let hash = FNV_OFFSET_BASIS;
  for (let index = 0; index < word.length; index++) {
    hash ^= word.charCodeAt(index);
    hash = Math.imul(hash, FNV_PRIME);
  }
  return hash >>> 0;
}

function embedText(text: string): number[] {
  const vector = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  for (const word of text.toLowerCase().match(WORD_PATTERN) ?? []) {
    vector[hashWord(word) % EMBEDDING_DIMENSIONS] += 1;
  }
  const length = Math.sqrt(vector.reduce((sum, value) => sum + value ** 2, 0));
  if (length === 0) return vector;
  return vector.map((value) => value / length);
}

export function createHashingEmbedder(): Embedder {
  return {
    async embed(texts) {
      return texts.map(embedText);
    },
  };
}
