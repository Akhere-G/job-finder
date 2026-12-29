import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { jobInsights } from "@/db/job-insight-schema";
import type { StoredProfileDetails } from "@/lib/accounts/read-profile-details";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import { DEFAULT_RESULT_VIEW, type ResultView } from "@/lib/search/result-view";
import { emptyTables, endConnection, testDb } from "../db";
import { testFactories } from "../db/factories";

const factory = testFactories(testDb);
const PROFILE: StoredProfileDetails = {
  profile: {
    summary: "Backend engineer",
    version: 1,
    onboardedAt: null,
    targetRoles: ["Backend Engineer"],
    minimumPay: null,
    payCurrency: null,
    payPeriod: null,
    homeTownKey: "london",
    maxDistanceMiles: 300,
    willingToRelocate: true,
    workModes: [],
    extraSkills: [],
    desiredSectors: [],
    unwantedSectors: [],
    companyValues: [],
    companySizes: [],
    needsVisaSponsorship: false,
    employmentTypes: [],
  },
  experiences: [
    {
      title: "Backend Engineer",
      company: "Acme",
      description: "Built APIs",
      startMonth: "2023-01-01",
      endMonth: null,
      skills: ["TypeScript"],
    },
  ],
  projects: [],
};
const NOW = new Date("2026-12-06T12:00:00.000Z");
const FRESH = new Date("2026-12-06T11:00:00.000Z");
const STALE = new Date("2026-12-05T11:00:00.000Z");
const FIRST_SEEN = new Date("2026-12-03T12:00:00.000Z");
const REQUEST_ID = "10000000-0000-4000-8000-000000000001";
const CRITERIA = {
  roles: [{ title: "Backend Engineer" }],
  location: "london",
  workMode: "in-office",
};

async function search(view: ResultView = DEFAULT_RESULT_VIEW) {
  const { runSearch } = await import("@/lib/search/search-service");
  return runSearch(testDb, searchCriteriaSchema.parse(CRITERIA), view, {
    now: () => NOW,
  });
}

beforeEach(emptyTables);
afterAll(endConnection);

describe("search with seeded data", () => {
  it("returns only eligible open jobs with employer, pay and per-job check time", async () => {
    const employer = await factory.employers.create({
      name: "Acme Engineering",
      websiteUrl: "https://example.com",
    });
    const board = await factory.employerBoards.create({
      employerId: employer.id,
      lastSuccessfulFetchAt: FRESH,
    });
    await factory.employerBoards.create({
      employerId: employer.id,
      lastSuccessfulFetchAt: FRESH,
    });
    const disabled = await factory.employerBoards.create({
      active: false,
      lastSuccessfulFetchAt: STALE,
    });
    const target = await factory.jobs.create({
      boardId: board.id,
      title: "Backend Engineer",
      locationText: "London, UK",
      workMode: "in_office",
      salaryMin: 52_000,
      salaryMax: 65_000,
      salaryCurrency: "GBP",
      salaryPeriod: "year",
      firstSeenAt: FIRST_SEEN,
      lastSeenAt: FRESH,
      description: "Internal raw job description.",
    });
    const unknown = await factory.jobs.create({ boardId: board.id });
    const employerApplication = await factory.jobs.create({
      boardId: board.id,
      applyUrl: "https://example.com/careers/123",
    });
    await factory.jobs.create({ boardId: board.id, closedAt: NOW });
    await factory.jobs.create({ boardId: board.id, locationScope: "non_uk" });
    await factory.jobs.create({ boardId: board.id, workMode: "remote" });
    await factory.jobs.create({ boardId: disabled.id });
    await factory.jobs.create({
      boardId: board.id,
      applyUrl: "http://jobs.ashbyhq.com/example/unsafe",
    });
    await factory.jobs.create({
      boardId: board.id,
      applyUrl: "https://example.com.unrelated.example/job",
    });

    const result = await search();

    expect(result.meta).toEqual({
      resultCount: 3,
      totalCount: 3,
      page: 1,
      pageCount: 1,
      sort: "best",
      hiddenCount: 0,
      tooFarCount: 0,
      avoidedSectorCount: 0,
      personalised: false,
      boardsChecked: 2,
      employerCount: 1,
      partialCoverage: false,
      oldestCheckAt: FRESH.toISOString(),
    });
    expect(result.data.results.map((job) => job.jobId)).toEqual([
      target.id,
      unknown.id,
      employerApplication.id,
    ]);
    expect(result.data.results[0]).toMatchObject({
      company: { id: employer.id, name: employer.name },
      title: "Backend Engineer",
      location: "London, UK",
      workMode: "in-office",
      salary: { min: 52_000, max: 65_000, currency: "GBP", period: "year" },
      postedAt: null,
      firstSeenAt: FIRST_SEEN.toISOString(),
      lastCheckedAt: FRESH.toISOString(),
      source: "ashby",
    });
    expect(result.data.results[1]).toMatchObject({
      location: null,
      salary: null,
      workMode: "unspecified",
    });
    expect(result.data.results[0]).not.toHaveProperty("score");
    expect(result.data.results[0]).not.toHaveProperty("description");
    const { searchResponseSchema } = await import("@/lib/search/response");
    expect(
      searchResponseSchema.safeParse({
        data: result.data,
        meta: { ...result.meta, requestId: REQUEST_ID },
      }).success,
    ).toBe(true);
  });

  it("counts every displayable match and returns one page at a time", async () => {
    const board = await factory.employerBoards.create({
      lastSuccessfulFetchAt: FRESH,
    });
    const best = await factory.jobs.create({
      boardId: board.id,
      title: "Backend Engineer",
      workMode: "in_office",
    });
    for (let index = 0; index < 24; index += 1) {
      await factory.jobs.create({ boardId: board.id });
    }
    await factory.jobs.create({
      boardId: board.id,
      applyUrl: "http://jobs.ashbyhq.com/example/unsafe",
    });

    const first = await search();
    const second = await search({ ...DEFAULT_RESULT_VIEW, page: 2 });

    expect(first.data.results).toHaveLength(20);
    expect(first.data.results[0]?.jobId).toBe(best.id);
    expect(first.meta).toMatchObject({
      resultCount: 20,
      totalCount: 25,
      page: 1,
      pageCount: 2,
    });
    expect(second.data.results).toHaveLength(5);
    expect(second.meta).toMatchObject({
      resultCount: 5,
      totalCount: 25,
      page: 2,
      pageCount: 2,
    });
  });

  it("serves the last page for a page past the end", async () => {
    const board = await factory.employerBoards.create({
      lastSuccessfulFetchAt: FRESH,
    });
    for (let index = 0; index < 21; index += 1) {
      await factory.jobs.create({ boardId: board.id });
    }

    const result = await search({ ...DEFAULT_RESULT_VIEW, page: 5 });

    expect(result.data.results).toHaveLength(1);
    expect(result.meta).toMatchObject({
      totalCount: 21,
      page: 2,
      pageCount: 2,
    });
  });

  it("sorts by highest comparable salary with unpaid listings last", async () => {
    const board = await factory.employerBoards.create({
      lastSuccessfulFetchAt: FRESH,
    });
    const pay = { salaryCurrency: "GBP", salaryPeriod: "year" } as const;
    const unpaid = await factory.jobs.create({
      boardId: board.id,
      title: "Backend Engineer",
      workMode: "in_office",
    });
    const lower = await factory.jobs.create({
      ...pay,
      boardId: board.id,
      salaryMin: 40_000,
      salaryMax: 50_000,
    });
    const higher = await factory.jobs.create({
      ...pay,
      boardId: board.id,
      salaryMin: 70_000,
      salaryMax: 90_000,
    });

    const result = await search({ ...DEFAULT_RESULT_VIEW, sort: "salary" });

    expect(result.data.results.map(({ jobId }) => jobId)).toEqual([
      higher.id,
      lower.id,
      unpaid.id,
    ]);
    expect(result.meta.sort).toBe("salary");
  });

  it("returns stored results from stale boards without changing lease or attempt state", async () => {
    const stale = await factory.employerBoards.create({
      lastSuccessfulFetchAt: STALE,
      lastAttemptAt: STALE,
      fetchLeaseToken: "10000000-0000-4000-8000-000000000002",
      fetchLeaseExpiresAt: new Date("2026-12-06T12:02:00.000Z"),
    });
    await factory.employerBoards.create();
    const job = await factory.jobs.create({
      boardId: stale.id,
      lastSeenAt: STALE,
    });
    const boardsBefore = await testDb.query.employerBoards.findMany({
      orderBy: { id: "asc" },
    });

    const result = await search();

    expect(result.meta).toEqual({
      resultCount: 1,
      totalCount: 1,
      page: 1,
      pageCount: 1,
      sort: "best",
      hiddenCount: 0,
      tooFarCount: 0,
      avoidedSectorCount: 0,
      personalised: false,
      boardsChecked: 2,
      employerCount: 2,
      partialCoverage: true,
      oldestCheckAt: STALE.toISOString(),
    });
    expect(result.data.results).toMatchObject([
      { jobId: job.id, lastCheckedAt: STALE.toISOString() },
    ]);
    const boardsAfter = await testDb.query.employerBoards.findMany({
      orderBy: { id: "asc" },
    });
    expect(boardsAfter).toEqual(boardsBefore);
  });

  it("returns an empty result when every board is stale and there are no open jobs", async () => {
    const board = await factory.employerBoards.create({
      lastSuccessfulFetchAt: STALE,
    });
    await factory.jobs.create({ boardId: board.id, closedAt: STALE });

    await expect(search()).resolves.toEqual({
      data: { results: [] },
      meta: {
        resultCount: 0,
        totalCount: 0,
        page: 1,
        pageCount: 1,
        sort: "best",
        hiddenCount: 0,
        tooFarCount: 0,
        avoidedSectorCount: 0,
        personalised: false,
        boardsChecked: 1,
        employerCount: 1,
        partialCoverage: true,
        oldestCheckAt: STALE.toISOString(),
      },
    });
  });

  it("returns empty results and no oldest check for an empty catalogue", async () => {
    await expect(search()).resolves.toEqual({
      data: { results: [] },
      meta: {
        resultCount: 0,
        totalCount: 0,
        page: 1,
        pageCount: 1,
        sort: "best",
        hiddenCount: 0,
        tooFarCount: 0,
        avoidedSectorCount: 0,
        personalised: false,
        boardsChecked: 0,
        employerCount: 0,
        partialCoverage: false,
        oldestCheckAt: null,
      },
    });
  });

  it("shows one card per employer, title and location, keeping the newest and the older row", async () => {
    const employer = await factory.employers.create();
    const greenhouse = await factory.employerBoards.create({
      employerId: employer.id,
      lastSuccessfulFetchAt: FRESH,
    });
    const lever = await factory.employerBoards.create({
      employerId: employer.id,
      lastSuccessfulFetchAt: FRESH,
    });
    const posting = {
      title: "Backend Engineer",
      locationText: "London, UK",
      workMode: "in_office" as const,
    };
    const older = await factory.jobs.create({
      ...posting,
      boardId: greenhouse.id,
      firstSeenAt: FIRST_SEEN,
    });
    const newer = await factory.jobs.create({
      ...posting,
      boardId: lever.id,
      title: "backend  engineer",
      firstSeenAt: FRESH,
    });
    const elsewhere = await factory.jobs.create({
      ...posting,
      boardId: greenhouse.id,
      locationText: "Manchester, UK",
    });

    const result = await search();

    expect(
      result.data.results.map(({ jobId, collapsedCount }) => ({
        jobId,
        collapsedCount,
      })),
    ).toEqual([
      { jobId: newer.id, collapsedCount: 1 },
      { jobId: elsewhere.id, collapsedCount: 0 },
    ]);
    const { loadJobDetail } = await import("@/lib/jobs/job-detail");
    await expect(loadJobDetail(testDb, older.id)).resolves.toMatchObject({
      firstSeenAt: FIRST_SEEN.toISOString(),
      closed: false,
    });
  });

  it("keeps jobs at every level, because a search has no level", async () => {
    const board = await factory.employerBoards.create({
      lastSuccessfulFetchAt: FRESH,
    });
    await factory.jobs.create({ boardId: board.id, seniority: "senior" });
    await factory.jobs.create({ boardId: board.id });
    await factory.jobs.create({ boardId: board.id, seniority: "junior" });
    await factory.jobs.create({ boardId: board.id, seniority: "lead" });
    const { runSearch } = await import("@/lib/search/search-service");

    const result = await runSearch(
      testDb,
      searchCriteriaSchema.parse(CRITERIA),
      DEFAULT_RESULT_VIEW,
      { now: () => NOW },
    );

    expect(result.meta.totalCount).toBe(4);
  });

  it("assesses each job against the profile, hides roles that might not be a fit and sorts by distance", async () => {
    const board = await factory.employerBoards.create({
      lastSuccessfulFetchAt: FRESH,
    });
    const london = await factory.jobs.create({
      boardId: board.id,
      title: "Backend Engineer",
      seniority: "mid",
      locationText: "London, UK",
      locationScope: "uk",
      jobLocationKeys: ["london"],
      workMode: "in_office",
    });
    const leeds = await factory.jobs.create({
      boardId: board.id,
      title: "Backend Engineer",
      seniority: "mid",
      locationText: "Leeds, UK",
      locationScope: "uk",
      jobLocationKeys: ["leeds"],
      workMode: "in_office",
    });
    const unrelated = await factory.jobs.create({
      boardId: board.id,
      title: "Head of Sales Engineering",
      seniority: "lead",
      workMode: "in_office",
    });
    await testDb.insert(jobInsights).values({
      jobId: london.id,
      requiredSkills: ["TypeScript"],
      inputHash: "a".repeat(64),
      extractor: "rules",
      extractedAt: NOW,
    });
    const { runSearch } = await import("@/lib/search/search-service");
    const criteria = searchCriteriaSchema.parse({
      roles: [{ title: "Backend Engineer" }],
      location: "uk",
      workMode: "unspecified",
    });
    const options = { now: () => NOW, profile: PROFILE };

    const closest = await runSearch(
      testDb,
      criteria,
      { ...DEFAULT_RESULT_VIEW, sort: "closest" },
      options,
    );
    const everything = await runSearch(
      testDb,
      criteria,
      { ...DEFAULT_RESULT_VIEW, showAll: true },
      options,
    );

    expect(closest.meta).toMatchObject({ personalised: true, hiddenCount: 1 });
    expect(closest.data.results.map(({ jobId }) => jobId)).toEqual([
      london.id,
      leeds.id,
    ]);
    expect(closest.data.results[0]).toMatchObject({ distanceMiles: 0 });
    for (const result of closest.data.results) {
      expect(result.match).not.toBeNull();
    }
    expect(everything.meta).toMatchObject({ totalCount: 3, hiddenCount: 0 });
    expect(
      everything.data.results.find(({ jobId }) => jobId === unrelated.id)?.match
        ?.verdict,
    ).toBe("might_not_be_a_fit");
  });

  it("removes jobs beyond the maximum distance when the person will not relocate", async () => {
    const board = await factory.employerBoards.create({
      lastSuccessfulFetchAt: FRESH,
    });
    const london = await factory.jobs.create({
      boardId: board.id,
      title: "Backend Engineer",
      seniority: "mid",
      locationText: "London, UK",
      locationScope: "uk",
      jobLocationKeys: ["london"],
      workMode: "in_office",
    });
    await factory.jobs.create({
      boardId: board.id,
      title: "Backend Engineer",
      seniority: "mid",
      locationText: "Leeds, UK",
      locationScope: "uk",
      jobLocationKeys: ["leeds"],
      workMode: "in_office",
    });
    const { runSearch } = await import("@/lib/search/search-service");
    const criteria = searchCriteriaSchema.parse({
      roles: [{ title: "Backend Engineer" }],
      location: "uk",
      workMode: "unspecified",
    });
    const staying: StoredProfileDetails = {
      ...PROFILE,
      profile: {
        ...PROFILE.profile,
        maxDistanceMiles: 50,
        willingToRelocate: false,
      },
    };

    const result = await runSearch(
      testDb,
      criteria,
      { ...DEFAULT_RESULT_VIEW, showAll: true },
      { now: () => NOW, profile: staying },
    );

    expect(result.data.results.map(({ jobId }) => jobId)).toEqual([london.id]);
    expect(result.meta).toMatchObject({ totalCount: 1, tooFarCount: 1 });
  });

  it("hides jobs at employers in a sector the person avoids and counts them", async () => {
    const avoided = await factory.employers.create({ sector: "fintech" });
    const avoidedBoard = await factory.employerBoards.create({
      employerId: avoided.id,
      lastSuccessfulFetchAt: FRESH,
    });
    const keptBoard = await factory.employerBoards.create({
      lastSuccessfulFetchAt: FRESH,
    });
    const job = {
      title: "Backend Engineer",
      seniority: "mid" as const,
      locationText: "London, UK",
      locationScope: "uk" as const,
      jobLocationKeys: ["london"],
      workMode: "in_office" as const,
    };
    await factory.jobs.create({ ...job, boardId: avoidedBoard.id });
    const kept = await factory.jobs.create({ ...job, boardId: keptBoard.id });
    const { runSearch } = await import("@/lib/search/search-service");
    const criteria = searchCriteriaSchema.parse({
      roles: [{ title: "Backend Engineer" }],
      location: "uk",
      workMode: "unspecified",
    });
    const avoiding: StoredProfileDetails = {
      ...PROFILE,
      profile: { ...PROFILE.profile, unwantedSectors: ["fintech"] },
    };

    const result = await runSearch(
      testDb,
      criteria,
      { ...DEFAULT_RESULT_VIEW, showAll: true },
      { now: () => NOW, profile: avoiding },
    );

    expect(result.data.results.map(({ jobId }) => jobId)).toEqual([kept.id]);
    expect(result.meta).toMatchObject({ totalCount: 1, avoidedSectorCount: 1 });
  });
});
