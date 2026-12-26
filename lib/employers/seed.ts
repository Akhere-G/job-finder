import { and, eq, isNull, or, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { z } from "zod";
import {
  employerBoards,
  employers,
  EMPLOYER_REMOVAL_REASON,
  RETIRED_BOARD_REASON,
} from "../../db/employer-schema";
import { providerEnum } from "../../db/enums";
import { jobs } from "../../db/job-schema";
import type { relations } from "../../db/schema";
import type { BoardReference } from "../ats/job-api";
import {
  COMPANY_SIZE_BANDS,
  EMPLOYER_SECTORS,
  SPONSOR_CHECK_DATE_PATTERN,
} from "../domain/employer-profile";

type Database = NodePgDatabase<typeof relations>;

const boardSeedSchema = z.object({
  provider: z.enum(providerEnum.enumValues),
  region: z.string().trim().min(1),
  boardToken: z.string().trim().min(1),
  disabledReason: z.literal(RETIRED_BOARD_REASON).optional(),
});

const sponsorRegisterSchema = z.strictObject({
  listed: z.boolean(),
  checkedOn: z.string().regex(SPONSOR_CHECK_DATE_PATTERN),
});

const employerSeedSchema = z.object({
  name: z.string().trim().min(1),
  websiteUrl: z.url({ protocol: /^https$/ }),
  sector: z.enum(EMPLOYER_SECTORS).optional(),
  sizeBand: z.enum(COMPANY_SIZE_BANDS).default("unknown"),
  sponsorRegister: sponsorRegisterSchema.optional(),
  boards: z.array(boardSeedSchema).min(1),
});

const seedDataSchema = z.array(employerSeedSchema);

export type EmployerSeed = z.infer<typeof employerSeedSchema>;

export function parseSeedData(data: unknown): EmployerSeed[] {
  return seedDataSchema.parse(data);
}

export function normaliseName(name: string): string {
  return name.trim().toLowerCase();
}

async function retireBoard(
  database: Database,
  employerId: string,
  board: BoardReference,
) {
  const [retired] = await database
    .update(employerBoards)
    .set({
      active: false,
      disabledReason: RETIRED_BOARD_REASON,
      fetchLeaseToken: null,
      fetchLeaseExpiresAt: null,
    })
    .where(
      and(
        eq(employerBoards.employerId, employerId),
        eq(employerBoards.provider, board.provider),
        eq(employerBoards.region, board.region),
        eq(employerBoards.boardToken, board.boardToken),
        sql`${employerBoards.disabledReason} IS DISTINCT FROM ${EMPLOYER_REMOVAL_REASON}`,
        or(
          eq(employerBoards.active, true),
          sql`${employerBoards.disabledReason} IS DISTINCT FROM ${RETIRED_BOARD_REASON}`,
        ),
      ),
    )
    .returning({ id: employerBoards.id });

  if (!retired) return "absent or already retired";

  await database
    .update(jobs)
    .set({ closedAt: new Date() })
    .where(and(eq(jobs.boardId, retired.id), isNull(jobs.closedAt)));
  return "retired";
}

function employerProfile(employer: EmployerSeed) {
  return {
    sector: employer.sector ?? null,
    sizeBand: employer.sizeBand,
    visaSponsorListed: employer.sponsorRegister?.listed ?? null,
    visaSponsorCheckedOn: employer.sponsorRegister?.checkedOn ?? null,
  };
}

async function seedEmployer(database: Database, employer: EmployerSeed) {
  await database.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: employers.id })
      .from(employers)
      .where(
        sql`lower(trim(${employers.name})) = ${normaliseName(employer.name)}`,
      );

    if (!existing && employer.boards.every((board) => board.disabledReason)) {
      return;
    }

    if (existing) {
      const removal = await tx.query.employerBoards.findFirst({
        columns: { id: true },
        where: {
          employerId: existing.id,
          disabledReason: EMPLOYER_REMOVAL_REASON,
        },
      });
      if (removal) {
        console.log(`${employer.name}: removal request preserved`);
        return;
      }
    }

    const profile = employerProfile(employer);
    if (existing) {
      await tx
        .update(employers)
        .set(profile)
        .where(eq(employers.id, existing.id));
    }
    const employerId =
      existing?.id ??
      (
        await tx
          .insert(employers)
          .values({
            name: employer.name,
            websiteUrl: employer.websiteUrl,
            ...profile,
          })
          .returning({ id: employers.id })
      )[0].id;

    for (const board of employer.boards) {
      const label = `${employer.name}: ${board.provider}/${board.region}/${board.boardToken}`;
      if (board.disabledReason) {
        console.log(`${label} ${await retireBoard(tx, employerId, board)}`);
        continue;
      }

      const inserted = await tx
        .insert(employerBoards)
        .values({ employerId, ...board })
        .onConflictDoNothing()
        .returning({ id: employerBoards.id });

      const outcome = inserted.length > 0 ? "added" : "already present";
      console.log(`${label} ${outcome}`);
    }
  });
}

export async function seedEmployersAndBoards(
  database: Database,
  seedData: EmployerSeed[],
) {
  for (const employer of seedData) {
    await seedEmployer(database, employer);
  }
}
