import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  readCoverageSummary,
  readEmployerDirectory,
} from "@/lib/search/employer-coverage";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import { searchJobs } from "@/lib/search/search-jobs";
import { jobInsights } from "@/db/schema";
import { emptyTables, endConnection, testDb } from "../db";
import { testFactories } from "../db/factories";

const factory = testFactories(testDb);
const OLDER = new Date("2026-12-05T08:00:00.000Z");
const NEWER = new Date("2026-12-06T08:00:00.000Z");

beforeEach(emptyTables);
afterAll(endConnection);

async function seedCatalogue() {
  const beta = await factory.employers.create({
    name: "beta",
    websiteUrl: "https://beta.example",
  });
  const betaBoard = await factory.employerBoards.create({
    employerId: beta.id,
    lastSuccessfulFetchAt: NEWER,
  });
  const betaSecondBoard = await factory.employerBoards.create({
    employerId: beta.id,
    lastSuccessfulFetchAt: OLDER,
  });
  const betaRetiredBoard = await factory.employerBoards.create({
    employerId: beta.id,
    active: false,
    lastSuccessfulFetchAt: null,
  });
  await factory.jobs.create({ boardId: betaBoard.id, locationScope: "uk" });
  await factory.jobs.create({
    boardId: betaBoard.id,
    locationScope: "remote_uk_eligible",
  });
  await factory.jobs.create({
    boardId: betaSecondBoard.id,
    locationScope: "unknown",
  });
  await factory.jobs.create({ boardId: betaBoard.id, locationScope: "non_uk" });
  await factory.jobs.create({ boardId: betaBoard.id, closedAt: NEWER });
  await factory.jobs.create({ boardId: betaRetiredBoard.id });

  const alpha = await factory.employers.create({
    name: "Alpha",
    websiteUrl: null,
  });
  await factory.employerBoards.create({
    employerId: alpha.id,
    lastSuccessfulFetchAt: NEWER,
  });
  await factory.employerBoards.create({
    employerId: alpha.id,
    lastSuccessfulFetchAt: null,
  });

  const retired = await factory.employers.create({ name: "Retired" });
  const retiredBoard = await factory.employerBoards.create({
    employerId: retired.id,
    active: false,
    lastSuccessfulFetchAt: OLDER,
  });
  await factory.jobs.create({ boardId: retiredBoard.id });

  return { alpha, beta };
}

describe("employer coverage", () => {
  it("lists active employers with open UK job counts and last checked times", async () => {
    const { alpha, beta } = await seedCatalogue();

    const directory = await readEmployerDirectory(testDb);

    expect(directory).toMatchObject([
      {
        employerId: alpha.id,
        name: "Alpha",
        websiteUrl: null,
        lastCheckedAt: null,
        sector: null,
        sizeBand: "unknown",
        sponsorRegister: null,
        jobs: [],
      },
      {
        employerId: beta.id,
        name: "beta",
        websiteUrl: "https://beta.example",
        lastCheckedAt: OLDER.toISOString(),
      },
    ]);
    expect(directory[1].jobs).toHaveLength(3);
  });

  it("reads each open role's facts and its insight skills once each", async () => {
    const employer = await factory.employers.create({
      name: "Acme",
      sector: "ai_data",
      sizeBand: "midsize",
      visaSponsorListed: true,
      visaSponsorCheckedOn: "2026-12-20",
    });
    const board = await factory.employerBoards.create({
      employerId: employer.id,
    });
    const role = await factory.jobs.create({
      boardId: board.id,
      title: "Data Engineer",
      workMode: "hybrid",
      locationScope: "uk",
      jobLocationKeys: ["manchester"],
      seniority: "senior",
      salaryMin: 70_000,
      salaryMax: 90_000,
      salaryCurrency: "GBP",
      salaryPeriod: "year",
      firstSeenAt: NEWER,
    });
    await testDb.insert(jobInsights).values({
      jobId: role.id,
      requiredSkills: ["Python", "SQL"],
      niceToHaveSkills: ["SQL", "dbt"],
      inputHash: "a".repeat(64),
      extractor: "rules",
      extractedAt: NEWER,
    });
    await factory.jobs.create({ boardId: board.id, title: "No insights" });

    const [entry] = await readEmployerDirectory(testDb);

    expect(entry).toMatchObject({
      sector: "ai_data",
      sizeBand: "midsize",
      sponsorRegister: { listed: true, checkedOn: "2026-12-20" },
    });

    expect(entry.jobs).toContainEqual({
      jobId: role.id,
      title: "Data Engineer",
      locationText: role.locationText,
      applyUrl: role.applyUrl,
      workMode: "hybrid",
      locationScope: "uk",
      jobLocationKeys: ["manchester"],
      seniority: "senior",
      salaryMin: 70_000,
      salaryMax: 90_000,
      salaryCurrency: "GBP",
      salaryPeriod: "year",
      firstSeenAt: NEWER.toISOString(),
      skills: ["Python", "SQL", "dbt"],
    });
    expect(entry.jobs).toContainEqual(
      expect.objectContaining({ title: "No insights", skills: [] }),
    );
  });

  it("summarises active employers and the oldest board check", async () => {
    await seedCatalogue();

    await expect(readCoverageSummary(testDb)).resolves.toEqual({
      employerCount: 2,
      oldestCheckAt: OLDER,
    });
  });

  it("counts the same open UK jobs that search can return", async () => {
    await seedCatalogue();
    const criteria = searchCriteriaSchema.parse({
      roles: [{ title: "Engineer" }],
      location: "uk",
      workMode: "unspecified",
    });

    const directory = await readEmployerDirectory(testDb);
    const searchable = await searchJobs(criteria, testDb);

    const searchCounts = new Map<string, number>();
    for (const job of searchable) {
      const employerId = job.board?.employer?.id;
      if (!employerId) continue;
      searchCounts.set(employerId, (searchCounts.get(employerId) ?? 0) + 1);
    }
    for (const entry of directory) {
      expect(searchCounts.get(entry.employerId) ?? 0).toBe(entry.jobs.length);
    }
  });
});
