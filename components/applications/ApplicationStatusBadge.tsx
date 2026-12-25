import { Badge } from "@/components/ui/badge";
import type { ApplicationSummary } from "@/lib/domain/application-transitions";
import { APPLICATION_STATUS_LABELS } from "./application-labels";

export function ApplicationStatusBadge({
  application,
}: {
  application: ApplicationSummary | null;
}) {
  if (!application) return null;
  const { status } = application;
  if (status === null) return null;
  if (status === "saved")
    return <Badge>{APPLICATION_STATUS_LABELS.saved}</Badge>;
  if (status === "applied" || status === "interviewing" || status === "hired") {
    return <Badge tone="sage">{APPLICATION_STATUS_LABELS[status]}</Badge>;
  }
  return <Badge tone="grey">{APPLICATION_STATUS_LABELS[status]}</Badge>;
}
