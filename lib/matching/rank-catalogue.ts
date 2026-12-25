import type { Database } from "@/db/types";
import {
  HYBRID_TITLE_CANDIDATE_LIMIT,
  HYBRID_VECTOR_CANDIDATE_LIMIT,
  HYBRID_WEIGHTS,
} from "@/lib/config/parse-config";
import type { HybridWeights } from "@/lib/domain/hybrid-score";
import {
  readCatalogue,
  readCatalogueWith,
  type BoardCheck,
} from "@/lib/search/catalogue";
import { MAX_LIMIT, type SearchCriteria } from "@/lib/search/criteria";
import {
  activeRulesScoring,
  hybridScoringVersion,
  type RulesScoring,
} from "@/lib/search/score-job";
import { collapseCatalogueDuplicates } from "@/lib/search/search-jobs";
import {
  findHybridCandidates,
  type HybridCandidate,
} from "./find-hybrid-candidates";
import { rankHybridCandidates } from "./rank-hybrid-candidates";
import type { QueryEmbeddings } from "./read-query-embeddings";
import { selectTopMatches, type SelectedMatch } from "./select-top-matches";

export type RankedCatalogue = {
  boards: BoardCheck[];
  scoringMethod: "rules" | "hybrid";
  scoringVersion: string;
  candidateCount: number;
  matches: SelectedMatch<HybridCandidate["job"]>[];
};

export const MAX_MATCHES = MAX_LIMIT;

export async function rankByRules(
  db: Database,
  criteria: SearchCriteria,
  scoring: RulesScoring = activeRulesScoring(),
): Promise<RankedCatalogue> {
  const { boards, ranked } = await readCatalogue(db, criteria, scoring);
  return {
    boards,
    scoringMethod: "rules",
    scoringVersion: scoring.version,
    candidateCount: ranked.length,
    matches: selectTopMatches(ranked, MAX_MATCHES),
  };
}

export async function rankByHybrid(
  db: Database,
  criteria: SearchCriteria,
  queryEmbeddings: QueryEmbeddings,
  {
    weights = HYBRID_WEIGHTS,
    scoring = activeRulesScoring(),
  }: { weights?: HybridWeights; scoring?: RulesScoring } = {},
): Promise<RankedCatalogue> {
  const { boards, jobs: candidates } = await readCatalogueWith(db, (tx) =>
    findHybridCandidates(tx, criteria, {
      ...queryEmbeddings,
      limits: {
        vector: HYBRID_VECTOR_CANDIDATE_LIMIT,
        title: HYBRID_TITLE_CANDIDATE_LIMIT,
      },
    }),
  );
  const distinct = collapseCatalogueDuplicates(
    candidates,
    (candidate) => candidate.job,
  ).map(({ item }) => item);
  const ranked = rankHybridCandidates(criteria, distinct, weights, scoring);
  return {
    boards,
    scoringMethod: "hybrid",
    scoringVersion: hybridScoringVersion(scoring.version),
    candidateCount: ranked.length,
    matches: selectTopMatches(ranked, MAX_MATCHES),
  };
}
