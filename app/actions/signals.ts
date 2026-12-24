"use server";

import * as z from "zod";
import { db } from "@/db/client";
import { getUser } from "@/lib/auth/session";
import { markMatchSeen } from "@/lib/signals/signals";

const matchKeySchema = z.strictObject({
  searchRunId: z.uuid(),
  jobId: z.uuid(),
});

export async function markMatchSeenAction(key: unknown): Promise<boolean> {
  const parsed = matchKeySchema.safeParse(key);
  if (!parsed.success) return false;
  const user = await getUser();
  if (!user) return false;
  return markMatchSeen(db, user.id, parsed.data, new Date());
}
