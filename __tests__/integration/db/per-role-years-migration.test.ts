import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { savedSearches } from "../../../db/saved-search-schema";
import { searchRuns } from "../../../db/search-run-schema";
import {
  canonicaliseCriteria,
  compareCodeUnits,
} from "../../../lib/domain/canonicalise-criteria";
import { criteriaHash } from "../../../lib/searches/criteria-hash";
import { accountFactories } from "./account-factories";
import {
  emptyAuthTables,
  emptyTables,
  endConnection,
  MIGRATIONS_FOLDER,
  testDb,
} from "./index";
import { insertRun } from "./search-run-fixtures";

const MIGRATION_SUFFIX = "_per_role_years";
const STATEMENT_BREAKPOINT = "--> statement-breakpoint";
const UNRELATED_HASH = "f".repeat(64);

type V1Criteria = {
  schemaVersion: 1;
  roles: string[];
  location: "london" | "uk";
  workMode: "remote" | "hybrid";
  yearsExperience: number | null;
  minSalary: number | null;
  salaryPeriod: "year" | null;
  salaryCurrency: "GBP" | null;
  skills: string[];
};

const AWKWARD_ROLES = [
  "développeur",
  "🚀 rocket engineer",
  'senior "c\\" engineer',
  "zoo keeper",
  "éclair engineer",
].sort(compareCodeUnits);

const V1_WITH_YEARS_AND_SALARY: V1Criteria = {
  schemaVersion: 1,
  roles: AWKWARD_ROLES,
  location: "london",
  workMode: "hybrid",
  yearsExperience: 4,
  minSalary: 60000,
  salaryPeriod: "year",
  salaryCurrency: "GBP",
  skills: ["react", "typescript"],
};

const V1_WITHOUT_YEARS_OR_SALARY: V1Criteria = {
  schemaVersion: 1,
  roles: ["data engineer", "développeur"],
  location: "uk",
  workMode: "remote",
  yearsExperience: null,
  minSalary: null,
  salaryPeriod: null,
  salaryCurrency: null,
  skills: [],
};

const V1_WITH_ZERO_YEARS: V1Criteria = {
  ...V1_WITHOUT_YEARS_OR_SALARY,
  roles: ['"quoted" \\ analyst'],
  yearsExperience: 0,
};

const factory = accountFactories(testDb);

function expectedCanonical(v1: V1Criteria) {
  return canonicaliseCriteria({
    roles: v1.roles.map((title) =>
      v1.yearsExperience === null
        ? { title }
        : { title, yearsExperience: v1.yearsExperience },
    ),
    location: v1.location,
    workMode: v1.workMode,
    minSalary: v1.minSalary ?? undefined,
    salaryPeriod: v1.salaryPeriod ?? undefined,
    salaryCurrency: v1.salaryCurrency ?? undefined,
    skills: v1.skills,
  });
}

function perRoleYearsMigrationSql(): string {
  const folder = readdirSync(MIGRATIONS_FOLDER, { withFileTypes: true }).find(
    (entry) => entry.isDirectory() && entry.name.endsWith(MIGRATION_SUFFIX),
  );
  if (!folder) {
    throw new Error(
      `No migration folder ending in ${MIGRATION_SUFFIX} under ${MIGRATIONS_FOLDER}`,
    );
  }
  return readFileSync(
    path.join(MIGRATIONS_FOLDER, folder.name, "migration.sql"),
    "utf8",
  );
}

async function runPerRoleYearsMigration(): Promise<void> {
  const statements = perRoleYearsMigrationSql()
    .split(STATEMENT_BREAKPOINT)
    .map((statement) => statement.trim())
    .filter((statement) => statement.length > 0);
  for (const statement of statements) {
    await testDb.$client.query(statement);
  }
}

async function createV1Search(v1: V1Criteria, criteriaVersion = 1) {
  const created = await factory.savedSearches.create({
    criteria: v1,
    criteriaHash: UNRELATED_HASH,
    criteriaVersion,
  });
  if (!created.id) throw new Error("Saved search was not created");
  return created.id;
}

async function findSearch(id: string) {
  const [row] = await testDb
    .select()
    .from(savedSearches)
    .where(eq(savedSearches.id, id));
  return row;
}

async function findRunSnapshot(id: string) {
  const [row] = await testDb
    .select()
    .from(searchRuns)
    .where(eq(searchRuns.id, id));
  return row;
}

async function allCriteriaRows() {
  const searches = await testDb
    .select({
      id: savedSearches.id,
      criteria: savedSearches.criteria,
      criteriaHash: savedSearches.criteriaHash,
      criteriaVersion: savedSearches.criteriaVersion,
    })
    .from(savedSearches)
    .orderBy(savedSearches.id);
  const runs = await testDb
    .select({
      id: searchRuns.id,
      criteriaSnapshot: searchRuns.criteriaSnapshot,
      criteriaVersion: searchRuns.criteriaVersion,
    })
    .from(searchRuns)
    .orderBy(searchRuns.id);
  return { searches, runs };
}

describe("per-role years data migration", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  it("rewrites version 1 saved search criteria to the canonical version 2 shape with each role carrying the old years", async () => {
    const withYears = await createV1Search(V1_WITH_YEARS_AND_SALARY);
    const withoutYears = await createV1Search(V1_WITHOUT_YEARS_OR_SALARY);
    const zeroYears = await createV1Search(V1_WITH_ZERO_YEARS);

    await runPerRoleYearsMigration();

    expect((await findSearch(withYears)).criteria).toEqual(
      expectedCanonical(V1_WITH_YEARS_AND_SALARY),
    );
    expect((await findSearch(withoutYears)).criteria).toEqual(
      expectedCanonical(V1_WITHOUT_YEARS_OR_SALARY),
    );
    expect((await findSearch(zeroYears)).criteria).toEqual(
      expectedCanonical(V1_WITH_ZERO_YEARS),
    );
  });

  it("recomputes each criteria hash in SQL to exactly the TypeScript criteriaHash, including non-ASCII, quote and backslash role text", async () => {
    const cases = [
      V1_WITH_YEARS_AND_SALARY,
      V1_WITHOUT_YEARS_OR_SALARY,
      V1_WITH_ZERO_YEARS,
    ];
    const ids: string[] = [];
    for (const v1 of cases) ids.push(await createV1Search(v1));

    await runPerRoleYearsMigration();

    const stored = await Promise.all(
      ids.map(async (id) => (await findSearch(id)).criteriaHash),
    );
    expect(stored).toEqual(
      cases.map((v1) => criteriaHash(expectedCanonical(v1))),
    );
  });

  it("rewrites version 1 run snapshots and leaves every criteria version unchanged", async () => {
    const searchId = await createV1Search(V1_WITH_YEARS_AND_SALARY, 3);
    const run = await insertRun(searchId, {
      criteriaVersion: 2,
      criteriaSnapshot: V1_WITH_YEARS_AND_SALARY,
    });

    await runPerRoleYearsMigration();

    const migratedRun = await findRunSnapshot(run.id);
    expect(migratedRun.criteriaSnapshot).toEqual(
      expectedCanonical(V1_WITH_YEARS_AND_SALARY),
    );
    expect(migratedRun.criteriaVersion).toBe(2);
    expect((await findSearch(searchId)).criteriaVersion).toBe(3);
  });

  it("leaves rows already at schema version 2 untouched", async () => {
    const v2Criteria = canonicaliseCriteria({
      roles: [
        { title: "Backend Engineer", yearsExperience: 5 },
        { title: "Data Engineer" },
      ],
      location: "london",
      workMode: "remote",
    });
    const created = await factory.savedSearches.create({
      criteria: v2Criteria,
      criteriaHash: criteriaHash(v2Criteria),
      criteriaVersion: 2,
    });
    if (!created.id) throw new Error("Saved search was not created");
    const run = await insertRun(created.id, { criteriaSnapshot: v2Criteria });
    const before = await allCriteriaRows();

    await runPerRoleYearsMigration();

    expect(await allCriteriaRows()).toEqual(before);
    expect((await findRunSnapshot(run.id)).criteriaSnapshot).toEqual(
      v2Criteria,
    );
  });

  it("changes nothing when run a second time", async () => {
    const searchId = await createV1Search(V1_WITH_YEARS_AND_SALARY);
    await createV1Search(V1_WITHOUT_YEARS_OR_SALARY);
    await insertRun(searchId, { criteriaSnapshot: V1_WITH_ZERO_YEARS });
    await runPerRoleYearsMigration();
    const afterFirstRun = await allCriteriaRows();

    await runPerRoleYearsMigration();

    expect(await allCriteriaRows()).toEqual(afterFirstRun);
  });
});
