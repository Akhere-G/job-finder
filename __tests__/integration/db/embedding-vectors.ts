export const TEST_EMBEDDING_DIMENSIONS = 1024;
export const TEST_EMBEDDING_MODEL = "amazon.titan-embed-text-v2:0";
export const TEST_EMBEDDED_AT = new Date("2026-01-02T03:04:05.000Z");
export const TEST_EMBEDDED_INPUT_HASH = "a".repeat(64);

export type VectorComponent = readonly [index: number, value: number];

export function sparseVector(
  components: readonly VectorComponent[],
  dimensions: number = TEST_EMBEDDING_DIMENSIONS,
): number[] {
  const vector = new Array<number>(dimensions).fill(0);
  for (const [index, value] of components) {
    vector[index] = value;
  }
  return vector;
}

export function toVectorLiteral(vector: readonly number[]): string {
  return `[${vector.join(",")}]`;
}

export function parseVectorLiteral(literal: string): number[] {
  const parsed: unknown = JSON.parse(literal);
  if (!Array.isArray(parsed)) {
    throw new Error("Expected a vector literal to parse to an array.");
  }
  return parsed.map(Number);
}
