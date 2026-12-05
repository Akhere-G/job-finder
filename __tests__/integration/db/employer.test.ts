import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { employers } from "../../../db/schema";
import {
  captureDatabaseError,
  FOREIGN_KEY_VIOLATION,
  UNIQUE_VIOLATION,
} from "./database-error";
import { testFactories } from "./factories";
import { emptyTables, endConnection, testDb } from "./index";

const BOARD_IDENTITY_CONSTRAINT =
  "employer_board_provider_region_board_token_unique";
const BOARD_EMPLOYER_FOREIGN_KEY =
  "employer_boards_employer_id_employers_id_fkey";
const MISSING_EMPLOYER_ID = "00000000-0000-0000-0000-000000000000";

const factory = testFactories(testDb);

async function findBoard(id: string) {
  return testDb.query.employerBoards.findFirst({ where: { id } });
}

describe("employers and employer_boards constraints", () => {
  beforeEach(emptyTables);
  afterAll(endConnection);

  it("rejects a second board with the same provider, region and board token", async () => {
    const board = await factory.employerBoards.create();

    const error = await captureDatabaseError(
      factory.employerBoards.create({
        employerId: board.employerId,
        provider: board.provider,
        region: board.region,
        boardToken: board.boardToken,
      }),
    );

    expect(error).toMatchObject({
      code: UNIQUE_VIOLATION,
      constraint: BOARD_IDENTITY_CONSTRAINT,
    });
  });

  it("accepts the same board token in a different region", async () => {
    const board = await factory.employerBoards.create({ region: "global" });

    const otherRegion = await factory.employerBoards.create({
      employerId: board.employerId,
      provider: board.provider,
      region: "eu",
      boardToken: board.boardToken,
    });

    expect(await findBoard(otherRegion.id)).toMatchObject({
      region: "eu",
      boardToken: board.boardToken,
    });
  });

  it("accepts the same board token on a different provider", async () => {
    const board = await factory.employerBoards.create({ provider: "ashby" });

    const otherProvider = await factory.employerBoards.create({
      employerId: board.employerId,
      provider: "greenhouse",
      region: board.region,
      boardToken: board.boardToken,
    });

    expect(await findBoard(otherProvider.id)).toMatchObject({
      provider: "greenhouse",
      boardToken: board.boardToken,
    });
  });

  it("rejects a board for an employer that does not exist", async () => {
    const error = await captureDatabaseError(
      factory.employerBoards.create({ employerId: MISSING_EMPLOYER_ID }),
    );

    expect(error).toMatchObject({
      code: FOREIGN_KEY_VIOLATION,
      constraint: BOARD_EMPLOYER_FOREIGN_KEY,
    });
  });

  it("refuses to delete an employer that still has a board", async () => {
    const board = await factory.employerBoards.create();

    const error = await captureDatabaseError(
      testDb.delete(employers).where(eq(employers.id, board.employerId)),
    );

    expect(error).toMatchObject({
      code: FOREIGN_KEY_VIOLATION,
      constraint: BOARD_EMPLOYER_FOREIGN_KEY,
    });
  });

  it("deletes an employer that has no boards", async () => {
    const employer = await factory.employers.create();

    const deleted = await testDb
      .delete(employers)
      .where(eq(employers.id, employer.id))
      .returning();

    expect(deleted).toHaveLength(1);
  });
});
