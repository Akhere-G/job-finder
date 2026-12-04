import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { employerBoards, jobs } from "../../../db/schema";
import {
  captureDatabaseError,
  CHECK_VIOLATION,
  FOREIGN_KEY_VIOLATION,
  UNIQUE_VIOLATION,
} from "./database-error";
import { testFactories } from "./factories";
import { emptyTables, endConnection, testDb } from "./index";

const JOB_IDENTITY_CONSTRAINT = "external_source_external_id_unique";
const JOB_BOARD_FOREIGN_KEY = "jobs_board_id_employer_boards_id_fkey";
const SALARY_MIN_POSITIVE = "salary_min_positive";
const SALARY_MAX_MORE_THAN_MIN = "salary_max_more_than_min";
const SALARY_CURRENCY_REQUIRED = "salary_currency_if_salary_min_or_max";
const SALARY_PERIOD_REQUIRED = "salary_period_if_salary_min_or_max";
const MISSING_BOARD_ID = "00000000-0000-0000-0000-000000000000";

const VALID_SALARY = {
  salaryMin: 50000,
  salaryMax: 70000,
  salaryCurrency: "GBP",
  salaryPeriod: "year",
} as const;

type SalaryFields = Pick<
  typeof jobs.$inferInsert,
  "salaryMin" | "salaryMax" | "salaryCurrency" | "salaryPeriod"
>;

type OneSidedSalary = { side: string; salary: SalaryFields };

const ONE_SIDED_SALARIES: OneSidedSalary[] = [
  {
    side: "minimum",
    salary: { salaryMin: 50000, salaryCurrency: "GBP", salaryPeriod: "year" },
  },
  {
    side: "maximum",
    salary: { salaryMax: 70000, salaryCurrency: "GBP", salaryPeriod: "year" },
  },
];

const factory = testFactories(testDb);

async function findJob(id: string) {
  return testDb.query.jobs.findFirst({ where: { id } });
}

describe("jobs constraints", () => {
  beforeEach(emptyTables);
  afterAll(endConnection);

  describe("identity", () => {
    it("rejects a second job with the same external source and external ID", async () => {
      const job = await factory.jobs.create();

      const error = await captureDatabaseError(
        factory.jobs.create({
          boardId: job.boardId,
          externalSource: job.externalSource,
          externalId: job.externalId,
        }),
      );

      expect(error).toMatchObject({
        code: UNIQUE_VIOLATION,
        constraint: JOB_IDENTITY_CONSTRAINT,
      });
    });

    it("accepts the same external ID from a different external source", async () => {
      const job = await factory.jobs.create({ externalSource: "ashby" });

      const otherSource = await factory.jobs.create({
        boardId: job.boardId,
        externalSource: "lever",
        externalId: job.externalId,
      });

      expect(await findJob(otherSource.id)).toMatchObject({
        externalSource: "lever",
        externalId: job.externalId,
      });
    });
  });

  describe("board foreign key", () => {
    it("rejects a job for a board that does not exist", async () => {
      const error = await captureDatabaseError(
        factory.jobs.create({ boardId: MISSING_BOARD_ID }),
      );

      expect(error).toMatchObject({
        code: FOREIGN_KEY_VIOLATION,
        constraint: JOB_BOARD_FOREIGN_KEY,
      });
    });

    it("refuses to delete a board that still has jobs", async () => {
      const job = await factory.jobs.create();

      const error = await captureDatabaseError(
        testDb.delete(employerBoards).where(eq(employerBoards.id, job.boardId)),
      );

      expect(error).toMatchObject({
        code: FOREIGN_KEY_VIOLATION,
        constraint: JOB_BOARD_FOREIGN_KEY,
      });
    });
  });

  describe("salary", () => {
    it("accepts a job with no salary", async () => {
      const job = await factory.jobs.create();

      expect(await findJob(job.id)).toMatchObject({
        salaryMin: null,
        salaryMax: null,
        salaryCurrency: null,
        salaryPeriod: null,
      });
    });

    it("accepts a complete salary range", async () => {
      const job = await factory.jobs.create(VALID_SALARY);

      expect(await findJob(job.id)).toMatchObject(VALID_SALARY);
    });

    it("rejects a minimum salary of zero", async () => {
      const error = await captureDatabaseError(
        factory.jobs.create({ ...VALID_SALARY, salaryMin: 0 }),
      );

      expect(error).toMatchObject({
        code: CHECK_VIOLATION,
        constraint: SALARY_MIN_POSITIVE,
      });
    });

    it("accepts a minimum salary of one", async () => {
      const job = await factory.jobs.create({ ...VALID_SALARY, salaryMin: 1 });

      expect(await findJob(job.id)).toMatchObject({ salaryMin: 1 });
    });

    it("rejects a maximum salary below the minimum", async () => {
      const error = await captureDatabaseError(
        factory.jobs.create({
          ...VALID_SALARY,
          salaryMin: 70000,
          salaryMax: 50000,
        }),
      );

      expect(error).toMatchObject({
        code: CHECK_VIOLATION,
        constraint: SALARY_MAX_MORE_THAN_MIN,
      });
    });

    it("accepts a maximum salary equal to the minimum", async () => {
      const job = await factory.jobs.create({
        ...VALID_SALARY,
        salaryMin: 60000,
        salaryMax: 60000,
      });

      expect(await findJob(job.id)).toMatchObject({
        salaryMin: 60000,
        salaryMax: 60000,
      });
    });

    it("rejects a salary without a currency", async () => {
      const error = await captureDatabaseError(
        factory.jobs.create({ ...VALID_SALARY, salaryCurrency: null }),
      );

      expect(error).toMatchObject({
        code: CHECK_VIOLATION,
        constraint: SALARY_CURRENCY_REQUIRED,
      });
    });

    it("rejects a salary without a period", async () => {
      const error = await captureDatabaseError(
        factory.jobs.create({ ...VALID_SALARY, salaryPeriod: null }),
      );

      expect(error).toMatchObject({
        code: CHECK_VIOLATION,
        constraint: SALARY_PERIOD_REQUIRED,
      });
    });

    it.each(ONE_SIDED_SALARIES)(
      "accepts a salary with only a $side, a currency and a period",
      async ({ salary }) => {
        const job = await factory.jobs.create(salary);

        expect(await findJob(job.id)).toMatchObject(salary);
      },
    );

    it.each(ONE_SIDED_SALARIES)(
      "rejects a salary with only a $side and no currency",
      async ({ salary }) => {
        const error = await captureDatabaseError(
          factory.jobs.create({ ...salary, salaryCurrency: null }),
        );

        expect(error).toMatchObject({
          code: CHECK_VIOLATION,
          constraint: SALARY_CURRENCY_REQUIRED,
        });
      },
    );

    it.each(ONE_SIDED_SALARIES)(
      "rejects a salary with only a $side and no period",
      async ({ salary }) => {
        const error = await captureDatabaseError(
          factory.jobs.create({ ...salary, salaryPeriod: null }),
        );

        expect(error).toMatchObject({
          code: CHECK_VIOLATION,
          constraint: SALARY_PERIOD_REQUIRED,
        });
      },
    );
  });
});
