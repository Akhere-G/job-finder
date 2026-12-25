import { cn } from "cn";

type SkeletonRowsProps = {
  rows: number;
  trailing?: boolean;
  label?: string;
  className?: string;
};

const SHIMMER_CLASS = "skeleton-shimmer rounded";

function SkeletonRow({ trailing }: { trailing: boolean }) {
  return (
    <div
      data-slot="skeleton-row"
      className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4 px-4 py-4 sm:px-5"
    >
      <div className="grid gap-2.5 py-1">
        <div className={cn(SHIMMER_CLASS, "h-4 w-3/5")} />
        <div className={cn(SHIMMER_CLASS, "h-3 w-2/5")} />
        <div className={cn(SHIMMER_CLASS, "h-3 w-4/5")} />
      </div>
      {trailing ? (
        <div className="flex gap-2">
          <div
            data-slot="skeleton-trailing"
            className={cn(SHIMMER_CLASS, "h-11 w-18 rounded-lg")}
          />
          <div className={cn(SHIMMER_CLASS, "size-11 rounded-lg")} />
        </div>
      ) : null}
    </div>
  );
}

function SkeletonRows({
  rows,
  trailing = false,
  label = "Loading",
  className,
}: SkeletonRowsProps) {
  const placeholders: number[] = [];
  for (let index = 0; index < rows; index += 1) {
    placeholders.push(index);
  }

  return (
    <div
      role="status"
      aria-busy="true"
      data-slot="skeleton-rows"
      className={className}
    >
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="divide-y divide-divider-soft">
        {placeholders.map((index) => (
          <SkeletonRow key={index} trailing={trailing} />
        ))}
      </div>
    </div>
  );
}

export { SkeletonRows };
