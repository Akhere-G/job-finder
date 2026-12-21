import { eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { profiles, type relations } from "@/db/schema";

export async function hasProfile(
  db: NodePgDatabase<typeof relations>,
  userId: string,
): Promise<boolean> {
  const [profile] = await db
    .select({ userId: profiles.userId })
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);
  return profile !== undefined;
}
