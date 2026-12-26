import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { jobInsights } from "../../../db/job-insight-schema";
import { loadJobFitDetails } from "../../../lib/jobs/job-fit";
import { accountFactories } from "../db/account-factories";
import { testFactories } from "../db/factories";
import { seedProfileDetails } from "../db/profile-fixtures";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";

const factory = testFactories(testDb);
const accounts = accountFactories(testDb);
const NOW = new Date("2026-12-25T09:00:00Z");

async function seedJob() {
  const job = await factory.jobs.create({
    title: "Frontend Engineer",
    seniority: "mid",
    locationText: "London, UK",
    jobLocationKeys: ["london"],
    workMode: "hybrid",
    salaryMin: 55_000,
    salaryMax: 70_000,
    salaryCurrency: "GBP",
    salaryPeriod: "year",
  });
  await testDb.insert(jobInsights).values({
    jobId: job.id,
    requiredSkills: ["React", "TypeScript", "Storybook"],
    niceToHaveSkills: ["Next.js"],
    requirements: ["3+ years building React apps", "Writes tests"],
    minYearsRequired: 3,
    seniorityHint: "mid",
    inputHash: "a".repeat(64),
    extractor: "nova-micro",
    extractedAt: NOW,
    responsibilities: ["Build the checkout"],
    benefits: [],
    applicationProcess: null,
    companyValues: ["Customers first"],
    sectionsVersion: 1,
  });
  return job;
}

describe("loadJobFitDetails", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  it("gives a guest the requirements and no fit", async () => {
    const job = await seedJob();

    await expect(
      loadJobFitDetails(testDb, { userId: null, jobId: job.id, now: NOW }),
    ).resolves.toEqual({
      requirements: ["3+ years building React apps", "Writes tests"],
      sections: {
        responsibilities: ["Build the checkout"],
        benefits: [],
        applicationProcess: [],
        companyValues: ["Customers first"],
      },
      fit: null,
    });
  });

  it("assesses the job against the signed-in person's Profile", async () => {
    const job = await seedJob();
    const user = await accounts.users.create();
    await seedProfileDetails(user.id, { version: 1, onboardedAt: NOW });

    const details = await loadJobFitDetails(testDb, {
      userId: user.id,
      jobId: job.id,
      now: NOW,
    });

    expect(details?.fit?.verdict).toBe("strong_match");
    expect(details?.fit?.badges).toContainEqual({
      label: "Pays your minimum",
      tone: "sage",
    });
    expect(details?.fit?.required).toEqual({
      have: ["React", "TypeScript"],
      fromProject: [],
      missing: ["Storybook"],
    });
    expect(details?.fit?.niceToHave.fromProject).toEqual(["Next.js"]);
  });

  it("gives no fit to someone without a Profile and nothing for an unknown job", async () => {
    const job = await seedJob();
    const user = await accounts.users.create();

    const withoutProfile = await loadJobFitDetails(testDb, {
      userId: user.id,
      jobId: job.id,
      now: NOW,
    });
    expect(withoutProfile?.fit).toBeNull();
    await expect(
      loadJobFitDetails(testDb, {
        userId: user.id,
        jobId: "00000000-0000-4000-8000-000000000099",
        now: NOW,
      }),
    ).resolves.toBeNull();
  });
});
