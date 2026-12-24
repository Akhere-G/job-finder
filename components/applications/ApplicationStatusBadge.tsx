import { Badge } from "@/components/ui/badge";
import type { ApplicationSummary } from "@/lib/domain/application-transitions";
import { APPLICATION_STATUS_LABELS } from "./application-labels";

export function ApplicationStatusBadge({
  application,
}: {
  application: ApplicationSummary | null;
}) {
  if (!application) return null;
  const { status, reviewState } = application;
  if (status === "applied") {
    return <Badge tone="sage">{APPLICATION_STATUS_LABELS.applied}</Badge>;
  }
  if (status !== "not_applied") {
    return <Badge tone="grey">{APPLICATION_STATUS_LABELS[status]}</Badge>;
  }
  if (reviewState === "saved") return <Badge>Saved</Badge>;
  return null;
}
