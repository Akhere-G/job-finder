import type { ScoutMood } from "@/components/ui/scout-illustration";
import type { CheckInAnswer, CheckInStatus } from "@/lib/domain/check-ins";

const DAY_MS = 24 * 60 * 60 * 1000;

type AnswerOption = { answer: CheckInAnswer; label: string };

export type CheckInReaction = {
  mood: ScoutMood;
  title: string;
  detail: string;
};

export const CHECK_IN_QUESTIONS: Record<CheckInStatus, string> = {
  applied: "Any news on your application?",
  interviewing: "How did the interviews go?",
};

export const CHECK_IN_OPTIONS: Record<CheckInStatus, AnswerOption[]> = {
  applied: [
    { answer: "interview", label: "I got an interview" },
    { answer: "rejected", label: "They said no" },
    { answer: "withdrew", label: "I withdrew" },
    { answer: "no_news", label: "No news yet" },
  ],
  interviewing: [
    { answer: "hired", label: "I got the job" },
    { answer: "rejected", label: "They said no" },
    { answer: "withdrew", label: "I withdrew" },
    { answer: "still", label: "Still interviewing" },
  ],
};

export const CHECK_IN_REACTIONS: Record<CheckInAnswer, CheckInReaction> = {
  interview: {
    mood: "happy",
    title: "Hot honey! That’s great news.",
    detail: "Moved to Interviewing. Good luck!",
  },
  hired: {
    mood: "happy",
    title: "You’ve been a busy bee!",
    detail: "Congratulations. Marked as Hired.",
  },
  rejected: {
    mood: "rest",
    title: "Their loss.",
    detail: "There are plenty more jobs in the hive. Marked as Rejected.",
  },
  withdrew: {
    mood: "rest",
    title: "Fair enough.",
    detail: "We’ll keep foraging for better fits. Marked as Withdrew.",
  },
  no_news: {
    mood: "rest",
    title: "No buzz yet.",
    detail: "We’ll check in again next week.",
  },
  still: {
    mood: "happy",
    title: "Keep buzzing!",
    detail: "We’ll check in again soon.",
  },
};

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

export function checkInSince(
  status: CheckInStatus,
  statusChangedAt: string,
  now: Date,
): string {
  const days = Math.max(
    0,
    Math.floor((now.getTime() - new Date(statusChangedAt).getTime()) / DAY_MS),
  );
  return status === "applied"
    ? `You applied ${plural(days, "day")} ago.`
    : `You’ve been interviewing for ${plural(days, "day")}.`;
}
