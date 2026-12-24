export type SignalsPageState =
  | { kind: "no_searches" }
  | { kind: "no_matches" }
  | { kind: "caught_up" }
  | { kind: "run_failed" }
  | { kind: "new_matches"; newCount: number };

type SearchMatches = {
  newestRunStatus: string | null;
  matches: { isNew: boolean }[];
};

export function signalsPageState(searches: SearchMatches[]): SignalsPageState {
  if (searches.length === 0) return { kind: "no_searches" };
  let total = 0;
  let newCount = 0;
  let runFailed = false;
  for (const search of searches) {
    if (search.newestRunStatus === "failed") runFailed = true;
    for (const match of search.matches) {
      total += 1;
      if (match.isNew) newCount += 1;
    }
  }
  if (newCount > 0) return { kind: "new_matches", newCount };
  if (runFailed) return { kind: "run_failed" };
  if (total === 0) return { kind: "no_matches" };
  return { kind: "caught_up" };
}
