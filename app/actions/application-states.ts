import { db } from "@/db/client";
import { findApplicationStates } from "@/lib/applications/find-application-states";
import { getUser } from "@/lib/auth/session";

export async function loadApplicationStatesAction(jobIds: string[]) {
  const user = await getUser();
  if (!user) return null;
  return findApplicationStates(db, user.id, jobIds);
}
