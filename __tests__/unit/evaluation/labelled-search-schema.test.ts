import { describe, expect, it } from "vitest";
import jobsFixture from "@/__tests__/fixtures/ranking-evaluation/jobs.json";
import searchesFixture from "@/__tests__/fixtures/ranking-evaluation/searches.json";
import { labelledSearchSetSchema } from "@/lib/evaluation/labelled-search-schema";

const MIN_SEARCHES = 20;
const MIN_RELEVANT_LABELS = 2;
const MIN_IRRELEVANT_LABELS = 2;
const DEFAULT_LIMIT = 20;

const LABELS = [
  { source: "greenhouse", externalId: "job-1", relevance: 2 },
  { source: "lever", externalId: "job-2", relevance: 0 },
];

function setWith(search: Record<string, unknown>) {
  return {
    searches: [
      {
        id: "backend-london",
        description: "Backend engineer in London",
        criteria: {
          roles: [{ title: "backend engineer" }],
          location: "london",
          workMode: "hybrid",
        },
        labels: LABELS,
        ...search,
      },
    ],
  };
}

describe("labelledSearchSetSchema", () => {
  it("accepts the ranking evaluation fixture and applies the criteria defaults", () => {
    const result = labelledSearchSetSchema.parse(searchesFixture);

    expect(result.searches.length).toBeGreaterThanOrEqual(MIN_SEARCHES);
    expect(result.searches[0].criteria.limit).toBe(DEFAULT_LIMIT);
  });

  it("accepts the same external id under different sources", () => {
    const result = labelledSearchSetSchema.safeParse(
      setWith({
        labels: [
          { source: "greenhouse", externalId: "job-1", relevance: 2 },
          { source: "lever", externalId: "job-1", relevance: 0 },
        ],
      }),
    );

    expect(result.success).toBe(true);
  });

  it.each([
    ["a relevance above 2", [{ ...LABELS[0], relevance: 3 }]],
    ["a negative relevance", [{ ...LABELS[0], relevance: -1 }]],
    ["a fractional relevance", [{ ...LABELS[0], relevance: 0.5 }]],
    ["an unknown source", [{ ...LABELS[0], source: "workday" }]],
    [
      "two labels for the same job",
      [LABELS[0], { ...LABELS[0], relevance: 1 }],
    ],
  ])("rejects %s", (_name, labels) => {
    expect(labelledSearchSetSchema.safeParse(setWith({ labels })).success).toBe(
      false,
    );
  });

  it.each([
    ["no roles", { roles: [], location: "london", workMode: "hybrid" }],
    [
      "an unknown location",
      { roles: [{ title: "a" }], location: "paris", workMode: "hybrid" },
    ],
    [
      "an unknown field",
      {
        roles: [{ title: "a" }],
        location: "london",
        workMode: "hybrid",
        colour: "red",
      },
    ],
  ])("rejects criteria with %s", (_name, criteria) => {
    expect(
      labelledSearchSetSchema.safeParse(setWith({ criteria })).success,
    ).toBe(false);
  });
});

describe("ranking evaluation fixtures", () => {
  const jobKeys = new Set(
    jobsFixture.jobs.map((job) => `${job.externalSource}:${job.externalId}`),
  );

  it("labels only jobs that exist in the jobs fixture", () => {
    const { searches } = labelledSearchSetSchema.parse(searchesFixture);
    const unknown: string[] = [];
    for (const search of searches) {
      for (const label of search.labels) {
        const key = `${label.source}:${label.externalId}`;
        if (!jobKeys.has(key)) unknown.push(`${search.id} ${key}`);
      }
    }

    expect(unknown).toEqual([]);
  });

  it("gives every search at least two relevant and two irrelevant labelled jobs", () => {
    const { searches } = labelledSearchSetSchema.parse(searchesFixture);
    const underLabelled: string[] = [];
    for (const search of searches) {
      const relevant = search.labels.filter((label) => label.relevance >= 1);
      const irrelevant = search.labels.filter((label) => label.relevance === 0);
      if (
        relevant.length < MIN_RELEVANT_LABELS ||
        irrelevant.length < MIN_IRRELEVANT_LABELS
      ) {
        underLabelled.push(search.id);
      }
    }

    expect(underLabelled).toEqual([]);
  });

  it("uses unique job keys and search ids", () => {
    const { searches } = labelledSearchSetSchema.parse(searchesFixture);

    expect(jobKeys.size).toBe(jobsFixture.jobs.length);
    expect(new Set(searches.map((search) => search.id)).size).toBe(
      searches.length,
    );
  });
});
