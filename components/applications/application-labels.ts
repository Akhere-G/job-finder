import type { ApplicationStatus } from "@/lib/domain/application-transitions";

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  not_applied: "Not applied",
  applied: "Applied",
  user_withdrew: "Withdrawn",
  company_rejected: "Rejected by employer",
};
