import { Badge } from "@/components/ui/badge";

const STATUS_BADGES = {
  active: { label: "Active", tone: "sage" },
  paused: { label: "Paused", tone: "grey" },
  archived: { label: "Archived", tone: "outline" },
} as const;

export function SearchStatusBadge({
  status,
}: {
  status: keyof typeof STATUS_BADGES;
}) {
  const { label, tone } = STATUS_BADGES[status];
  return <Badge tone={tone}>{label}</Badge>;
}
