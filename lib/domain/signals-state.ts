export type SignalsPageState =
  | { kind: "no_searches" }
  | { kind: "no_matches" }
  | { kind: "caught_up" }
  | { kind: "new_matches"; newCount: number };

type SearchMatches = { matches: { isNew: boolean }[] };

export function signalsPageState(searches: SearchMatches[]): SignalsPageState {
  if (searches.length === 0) return { kind: "no_searches" };
  let total = 0;
  let newCount = 0;
  for (const search of searches) {
    for (const match of search.matches) {
      total += 1;
      if (match.isNew) newCount += 1;
    }
  }
  if (total === 0) return { kind: "no_matches" };
  if (newCount === 0) return { kind: "caught_up" };
  return { kind: "new_matches", newCount };
}
