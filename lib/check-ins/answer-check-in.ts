import { and, eq } from "drizzle-orm";
import { applications, users } from "@/db/schema";
import type { Application } from "@/db/application-schema";
import type { Database } from "@/db/types";
import { applyApplicationChange } from "@/lib/domain/application-transitions";
import {
  checkInAnswerStatus,
  nextCheckInDueAt,
  type CheckInAnswer,
} from "@/lib/domain/check-ins";
import { findCheckInCandidates } from "./find-check-in-candidates";

export type CheckInAnswerResult =
  | { outcome: "answered"; application: Application; statusChanged: boolean }
  | { outcome: "not_found" }
  | { outcome: "answer_not_allowed" };

export async function answerCheckIn(
  db: Database,
  userId: string,
  { jobId, answer }: { jobId: string; answer: CheckInAnswer },
  now: Date,
): Promise<CheckInAnswerResult> {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(applications)
      .where(
        and(eq(applications.userId, userId), eq(applications.jobId, jobId)),
      )
      .for("update");
    if (!current) return { outcome: "not_found" };

    const status = checkInAnswerStatus(current.status, answer);
    if (!status) return { outcome: "answer_not_allowed" };

    const next = applyApplicationChange(current, { status }, now);
    const [updated] = await tx
      .update(applications)
      .set({ ...next, lastCheckInAt: now, updatedAt: now })
      .where(eq(applications.id, current.id))
      .returning();

    const remaining = await findCheckInCandidates(tx, userId, now);
    if (remaining.length === 0) {
      await tx
        .update(users)
        .set({ checkInDueAt: nextCheckInDueAt(now) })
        .where(eq(users.id, userId));
    }

    return {
      outcome: "answered",
      application: updated,
      statusChanged: updated.status !== current.status,
    };
  });
}

export async function snoozeCheckIns(
  db: Database,
  userId: string,
  now: Date,
): Promise<Date> {
  const checkInDueAt = nextCheckInDueAt(now);
  await db.update(users).set({ checkInDueAt }).where(eq(users.id, userId));
  return checkInDueAt;
}

export async function findCheckInUser(
  db: Database,
  userId: string,
): Promise<{ createdAt: Date; checkInDueAt: Date | null } | undefined> {
  const [user] = await db
    .select({ createdAt: users.createdAt, checkInDueAt: users.checkInDueAt })
    .from(users)
    .where(eq(users.id, userId));
  return user;
}
