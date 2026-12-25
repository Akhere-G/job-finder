import "server-only";
import { db } from "@/db/client";
import { readProfileDetails } from "@/lib/accounts/read-profile-details";
import { findGazetteerPlace } from "@/lib/domain/distance";
import { londonDate } from "@/lib/domain/london-date";
import { describeMatchingProfile } from "@/lib/domain/match-days";
import {
  listMatchDays,
  loadMatchDay,
  type DailyJob,
  type MatchDay,
} from "@/lib/jobs/daily-jobs";
import { runTodaysMatch } from "@/lib/matching/run-todays-match";

export type DailyJobsPage =
  | { kind: "no_profile" }
  | {
      kind: "ready";
      today: string;
      days: MatchDay[];
      todaysJobs: DailyJob[];
      profileSummary: string;
    };

export async function loadDailyJobsPage(
  userId: string,
): Promise<DailyJobsPage> {
  const stored = await readProfileDetails(db, userId);
  if (!stored) return { kind: "no_profile" };

  await runTodaysMatch({ db, now: () => new Date() }, userId);
  const now = new Date();
  const today = londonDate(now);
  const days = await listMatchDays(db, userId);
  const hasToday = days.some((day) => day.matchedOn === today);
  const todaysJobs = hasToday
    ? await loadMatchDay(db, { userId, matchedOn: today, stored, now })
    : [];
  const { profile } = stored;
  const homeTown = profile.homeTownKey
    ? findGazetteerPlace(profile.homeTownKey)
    : null;

  return {
    kind: "ready",
    today,
    days,
    todaysJobs,
    profileSummary: describeMatchingProfile({
      targetRoles: profile.targetRoles,
      minimumPay: profile.minimumPay,
      payPeriod: profile.payPeriod,
      homeTownName: homeTown?.name ?? null,
      maxDistanceMiles: profile.maxDistanceMiles,
      workModes: profile.workModes,
    }),
  };
}
