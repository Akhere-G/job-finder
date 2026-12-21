import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function SubmitButton({
  label,
  busyLabel,
  isBusy,
}: {
  label: string;
  busyLabel: string;
  isBusy: boolean;
}) {
  return (
    <Button
      type="submit"
      className="w-full border-(--primary-border) px-6 font-semibold aria-disabled:pointer-events-none aria-disabled:opacity-50"
      aria-disabled={isBusy || undefined}
      aria-busy={isBusy || undefined}
    >
      {isBusy && <LoaderCircle aria-hidden="true" className="animate-spin" />}
      {isBusy ? busyLabel : label}
    </Button>
  );
}
