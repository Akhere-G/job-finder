import { and, eq, isNotNull } from "drizzle-orm";
import { accounts } from "@/db/schema";
import type { Database } from "@/db/types";

const CREDENTIAL_PROVIDER_ID = "credential";

export async function hasPassword(
  db: Database,
  userId: string,
): Promise<boolean> {
  const [account] = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(
      and(
        eq(accounts.userId, userId),
        eq(accounts.providerId, CREDENTIAL_PROVIDER_ID),
        isNotNull(accounts.password),
      ),
    )
    .limit(1);
  return account !== undefined;
}
