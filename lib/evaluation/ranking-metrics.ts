export type RelevanceLabels = ReadonlyMap<string, number>;

const RELEVANT_FROM = 1;
const FIRST_POSITION_OFFSET = 2;

function topK(resultIds: readonly string[], k: number): string[] {
  return resultIds.slice(0, k);
}

function isRelevant(relevance: number | undefined): boolean {
  return relevance !== undefined && relevance >= RELEVANT_FROM;
}

function gain(relevance: number): number {
  return 2 ** relevance - 1;
}

function discountedGain(relevances: readonly number[]): number {
  let total = 0;
  for (let index = 0; index < relevances.length; index++) {
    total += gain(relevances[index]) / Math.log2(index + FIRST_POSITION_OFFSET);
  }
  return total;
}

export function precisionAtK(
  resultIds: readonly string[],
  labels: RelevanceLabels,
  k: number,
): number {
  let relevant = 0;
  for (const id of topK(resultIds, k)) {
    if (isRelevant(labels.get(id))) relevant++;
  }
  return relevant / k;
}

export function recallAtK(
  resultIds: readonly string[],
  labels: RelevanceLabels,
  k: number,
): number {
  let labelledRelevant = 0;
  for (const relevance of labels.values()) {
    if (isRelevant(relevance)) labelledRelevant++;
  }
  if (labelledRelevant === 0) return 0;

  let found = 0;
  for (const id of topK(resultIds, k)) {
    if (isRelevant(labels.get(id))) found++;
  }
  return found / labelledRelevant;
}

export function ndcgAtK(
  resultIds: readonly string[],
  labels: RelevanceLabels,
  k: number,
): number {
  const returned: number[] = [];
  for (const id of topK(resultIds, k)) {
    returned.push(labels.get(id) ?? 0);
  }
  const ideal = [...labels.values()].sort((a, b) => b - a).slice(0, k);
  const idealGain = discountedGain(ideal);
  if (idealGain === 0) return 0;
  return discountedGain(returned) / idealGain;
}
