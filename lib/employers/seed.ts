import { sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { z } from "zod";
import { employerBoards, employers } from "../../db/employer-schema";
import { providerEnum } from "../../db/enums";
import type { relations } from "../../db/schema";

type Database = NodePgDatabase<typeof relations>;

const boardSeedSchema = z.object({
  provider: z.enum(providerEnum.enumValues),
  region: z.string().trim().min(1),
  boardToken: z.string().trim().min(1),
});

const employerSeedSchema = z.object({
  name: z.string().trim().min(1),
  websiteUrl: z.url({ protocol: /^https$/ }),
  boards: z.array(boardSeedSchema).min(1),
});

const seedDataSchema = z.array(employerSeedSchema);

export type EmployerSeed = z.infer<typeof employerSeedSchema>;

export function parseSeedData(data: unknown): EmployerSeed[] {
  return seedDataSchema.parse(data);
}

function normaliseName(name: string): string {
  return name.trim().toLowerCase();
}

async function seedEmployer(database: Database, employer: EmployerSeed) {
  await database.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: employers.id })
      .from(employers)
      .where(
        sql`lower(trim(${employers.name})) = ${normaliseName(employer.name)}`,
      );

    const employerId =
      existing?.id ??
      (
        await tx
          .insert(employers)
          .values({ name: employer.name, websiteUrl: employer.websiteUrl })
          .returning({ id: employers.id })
      )[0].id;

    for (const board of employer.boards) {
      const inserted = await tx
        .insert(employerBoards)
        .values({ employerId, ...board })
        .onConflictDoNothing()
        .returning({ id: employerBoards.id });

      const outcome = inserted.length > 0 ? "added" : "already present";
      console.log(
        `${employer.name}: ${board.provider}/${board.region}/${board.boardToken} ${outcome}`,
      );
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
