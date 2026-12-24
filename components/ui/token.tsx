import { cn } from "cn";

type TokenProps = {
  label: string;
  onRemove: () => void;
  className?: string;
};

function Token({ label, onRemove, className }: TokenProps) {
  return (
    <span
      data-slot="token"
      className={cn(
        "inline-flex max-w-full items-center gap-0.5 rounded-full border border-divider bg-primary-wash py-0.5 pr-0.5 pl-3 text-sm font-semibold",
        className,
      )}
    >
      <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
      <button
        type="button"
        aria-label={`Remove ${label}`}
        onClick={onRemove}
        className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-lg hover:bg-primary-soft active:bg-primary-soft"
      >
        <span aria-hidden="true">×</span>
      </button>
    </span>
  );
}

export { Token };
