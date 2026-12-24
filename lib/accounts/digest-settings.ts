import { eq } from "drizzle-orm";
import { users } from "@/db/auth-schema";
import type { Database } from "@/db/types";

export class EmailNotVerifiedError extends Error {}
export class UserNotFoundError extends Error {}

export type DigestSettings = {
  emailDigestsEnabled: boolean;
  emailVerified: boolean;
};

const settingsColumns = {
  emailDigestsEnabled: users.emailDigestsEnabled,
  emailVerified: users.emailVerified,
};

export async function readDigestSettings(
  db: Database,
  userId: string,
): Promise<DigestSettings> {
  const [settings] = await db
    .select(settingsColumns)
    .from(users)
    .where(eq(users.id, userId));
  if (!settings) throw new UserNotFoundError("User not found");
  return settings;
}

export async function setEmailDigests(
  db: Database,
  userId: string,
  enabled: boolean,
  now: Date,
): Promise<DigestSettings> {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select(settingsColumns)
      .from(users)
      .where(eq(users.id, userId))
      .for("update");
    if (!current) throw new UserNotFoundError("User not found");
    if (enabled && !current.emailVerified) {
      throw new EmailNotVerifiedError("Email is not verified");
    }
    const [updated] = await tx
      .update(users)
      .set({ emailDigestsEnabled: enabled, updatedAt: now })
      .where(eq(users.id, userId))
      .returning(settingsColumns);
    return updated;
  });
}
