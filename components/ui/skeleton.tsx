import { cn } from "cn";

function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      data-slot="skeleton"
      className={cn("my-2 h-3.5 rounded-md bg-skeleton", className)}
    />
  );
}

export { Skeleton };
