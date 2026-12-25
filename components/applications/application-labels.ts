import type { ApplicationStatus } from "@/lib/domain/application-transitions";

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  saved: "Saved",
  applied: "Applied",
  interviewing: "Interviewing",
  withdrew: "Withdrew",
  rejected: "Rejected",
  hired: "Hired",
};

export const NOT_TRACKED_LABEL = "Not tracked";
export const NOT_FOR_ME_LABEL = "Not for me";
