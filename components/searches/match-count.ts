export function topMatches(count: number): string {
  return `Top ${count} ${count === 1 ? "match" : "matches"}`;
}

export function matchCount(count: number): string {
  return `${count} ${count === 1 ? "match" : "matches"}`;
}
