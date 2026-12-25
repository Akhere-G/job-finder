import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { EMBEDDING_MODEL_ID } from "../../../lib/embeddings/embedding-model";
import { findHybridCandidates } from "../../../lib/matching/find-hybrid-candidates";
import type { SearchCriteria } from "../../../lib/search/criteria";
import { emptyTables, endConnection, testDb } from "../db";
import { sparseVector } from "../db/embedding-vectors";
import { testFactories } from "../db/factories";
import {
  NOW,
  createFreshBoard,
  createJob,
  hoursFrom,
} from "../db/search-run-fixtures";

const CURRENT_HASH = "a".repeat(64);
const OLD_HASH = "b".repeat(64);
const OTHER_MODEL_ID = "other-embedding-model:1";
const SIMILARITY_PRECISION = 6;
const SEARCH_AXIS = 0;
const OFF_AXIS = 1;

const CRITERIA: SearchCriteria = {
  roles: [{ title: "backend engineer" }],
  location: "london",
  workMode: "remote",
  limit: 20,
};

const SEARCH_EMBEDDING = sparseVector([[SEARCH_AXIS, 1]]);
const PROFILE_EMBEDDING = sparseVector([[OFF_AXIS, 1]]);
const GENEROUS_LIMITS = { vector: 80, title: 20 };

const catalogue = testFactories(testDb);

function vectorWithSimilarity(similarity: number): number[] {
  return sparseVector([
    [SEARCH_AXIS, similarity],
    [OFF_AXIS, Math.sqrt(1 - similarity * similarity)],
  ]);
}

function embeddedJob(similarity: number) {
  return {
    embeddingInputHash: CURRENT_HASH,
    embedding: vectorWithSimilarity(similarity),
    embeddedInputHash: CURRENT_HASH,
    embeddingModel: EMBEDDING_MODEL_ID,
    embeddedAt: NOW,
  };
}

function staleJob(similarity: number) {
  return { ...embeddedJob(similarity), embeddedInputHash: OLD_HASH };
}

function otherModelJob(similarity: number) {
  return { ...embeddedJob(similarity), embeddingModel: OTHER_MODEL_ID };
}

async function candidatesFor(
  limits = GENEROUS_LIMITS,
  profileEmbedding: number[] | null = null,
  criteria: SearchCriteria = CRITERIA,
) {
  return findHybridCandidates(testDb, criteria, {
    searchEmbedding: SEARCH_EMBEDDING,
    profileEmbedding,
    limits,
  });
}

function idsOf(candidates: Awaited<ReturnType<typeof candidatesFor>>) {
  return candidates.map((candidate) => candidate.job.id);
}

describe("findHybridCandidates", () => {
  beforeEach(async () => {
    await emptyTables();
  });
  afterAll(endConnection);

  it("returns the nearest embedded jobs first, up to the vector limit, with their similarities", async () => {
    const board = await createFreshBoard();
    const near = await createJob(board.id, {
      title: "Pastry Chef",
      ...embeddedJob(0.99),
    });
    const middle = await createJob(board.id, {
      title: "Pastry Chef",
      ...embeddedJob(0.9),
    });
    const far = await createJob(board.id, {
      title: "Pastry Chef",
      ...embeddedJob(0.7),
    });
    await createJob(board.id, { title: "Pastry Chef", ...embeddedJob(0.5) });

    const candidates = await candidatesFor({ vector: 3, title: 2 });

    expect(idsOf(candidates)).toEqual([near.id, middle.id, far.id]);
    expect(candidates[0].searchSimilarity).toBeCloseTo(
      0.99,
      SIMILARITY_PRECISION,
    );
    expect(candidates[2].searchSimilarity).toBeCloseTo(
      0.7,
      SIMILARITY_PRECISION,
    );
    expect(candidates[0].profileSimilarity).toBeNull();
    expect(candidates[0].job).not.toHaveProperty("embedding");
    expect(candidates[0].job.board.employer.name).toEqual(expect.any(String));
  });

  it("computes the Profile similarity when a Profile embedding is given", async () => {
    const board = await createFreshBoard();
    await createJob(board.id, { title: "Pastry Chef", ...embeddedJob(0.6) });

    const [candidate] = await candidatesFor(GENEROUS_LIMITS, PROFILE_EMBEDDING);

    expect(candidate.searchSimilarity).toBeCloseTo(0.6, SIMILARITY_PRECISION);
    expect(candidate.profileSimilarity).toBeCloseTo(0.8, SIMILARITY_PRECISION);
  });

  it("applies the hard filters before the limit so excluded jobs use up no slot", async () => {
    const board = await createFreshBoard();
    const inactiveBoard = await catalogue.employerBoards.create({
      active: false,
      lastSuccessfulFetchAt: hoursFrom(NOW, -1),
    });
    if (!inactiveBoard.id) throw new Error("Board was not created");
    await createJob(board.id, { ...embeddedJob(0.99), closedAt: NOW });
    await createJob(inactiveBoard.id, { ...embeddedJob(0.98) });
    await createJob(board.id, {
      ...embeddedJob(0.97),
      locationScope: "non_uk",
      locationPlaces: [],
    });
    await createJob(board.id, { ...embeddedJob(0.96), workMode: "in_office" });
    await createJob(board.id, {
      title: "Backend Engineer",
      locationScope: "non_uk",
      locationPlaces: [],
    });
    await createJob(board.id, { title: "Backend Engineer", closedAt: NOW });
    const allowed = await createJob(board.id, { ...embeddedJob(0.5) });
    const unspecifiedWorkMode = await createJob(board.id, {
      ...embeddedJob(0.4),
      workMode: "unspecified",
    });

    const candidates = await candidatesFor({ vector: 2, title: 2 });

    expect(idsOf(candidates)).toEqual([allowed.id, unspecifiedWorkMode.id]);
  });

  it("adds jobs without a valid embedding only when their title matches a role", async () => {
    const board = await createFreshBoard();
    const embedded = await createJob(board.id, {
      title: "Backend Engineer",
      ...embeddedJob(0.8),
    });
    const withoutEmbedding = await createJob(board.id, {
      title: "Senior BACKEND ENGINEER (Remote)",
    });
    const stale = await createJob(board.id, {
      title: "Backend Engineer II",
      ...staleJob(0.99),
    });
    const otherModel = await createJob(board.id, {
      title: "Backend Engineer III",
      ...otherModelJob(0.99),
    });
    await createJob(board.id, { title: "Pastry Chef" });
    await createJob(board.id, { title: "Pastry Chef", ...staleJob(0.99) });
    await createJob(board.id, { title: "Pastry Chef", ...otherModelJob(0.99) });

    const candidates = await candidatesFor();

    expect(idsOf(candidates)).toHaveLength(4);
    expect(new Set(idsOf(candidates))).toEqual(
      new Set([embedded.id, withoutEmbedding.id, stale.id, otherModel.id]),
    );
    expect(candidates[0].job.id).toBe(embedded.id);
    for (const candidate of candidates.slice(1)) {
      expect(candidate.searchSimilarity).toBeNull();
      expect(candidate.profileSimilarity).toBeNull();
    }
  });

  it("adds jobs without a valid embedding whose title is in a role's family", async () => {
    const board = await createFreshBoard();
    const related = await createJob(board.id, {
      title: "Senior API Developer",
    });
    await createJob(board.id, { title: "Data Scientist" });

    const candidates = await candidatesFor();

    expect(idsOf(candidates)).toEqual([related.id]);
  });

  it("keeps the newest title matches when more jobs than the title limit match", async () => {
    const board = await createFreshBoard();
    const oldest = await createJob(board.id, {
      title: "Backend Engineer",
      firstSeenAt: hoursFrom(NOW, -3),
    });
    const newest = await createJob(board.id, {
      title: "Backend Engineer",
      firstSeenAt: hoursFrom(NOW, -1),
    });
    const middle = await createJob(board.id, {
      title: "Backend Engineer",
      firstSeenAt: hoursFrom(NOW, -2),
    });

    const candidates = await candidatesFor({ vector: 5, title: 2 });

    expect(idsOf(candidates)).toEqual([newest.id, middle.id]);
    expect(idsOf(candidates)).not.toContain(oldest.id);
  });

  it("lists a job once and returns the same order every time", async () => {
    const board = await createFreshBoard();
    for (let index = 0; index < 4; index += 1) {
      await createJob(board.id, {
        title: "Backend Engineer",
        ...embeddedJob(0.7),
      });
    }
    await createJob(board.id, { title: "Backend Engineer" });

    const first = await candidatesFor();
    const second = await candidatesFor();

    expect(idsOf(first)).toHaveLength(5);
    expect(new Set(idsOf(first)).size).toBe(5);
    expect(idsOf(first).slice(0, 4)).toEqual(
      [...idsOf(first).slice(0, 4)].sort((a, b) => a.localeCompare(b)),
    );
    expect(idsOf(second)).toEqual(idsOf(first));
  });

  it("matches role names with regular expression characters literally", async () => {
    const board = await createFreshBoard();
    const cPlusPlus = await createJob(board.id, {
      title: "Senior C++ Developer",
    });
    const nodeJs = await createJob(board.id, {
      title: "Node.js Developer (Remote)",
    });
    const pipe = await createJob(board.id, { title: "Team A|B Lead" });
    await createJob(board.id, { title: "C Developer" });
    await createJob(board.id, { title: "NodeXjs Developer" });
    await createJob(board.id, { title: "A" });
    await createJob(board.id, { title: "B" });
    await createJob(board.id, { title: "C+++ Developer" });

    const candidates = await candidatesFor(GENEROUS_LIMITS, null, {
      ...CRITERIA,
      roles: [
        { title: "c++ developer" },
        { title: "node.js developer" },
        { title: "a|b" },
      ],
    });

    expect(new Set(idsOf(candidates))).toEqual(
      new Set([cPlusPlus.id, nodeJs.id, pipe.id]),
    );
  });
});
