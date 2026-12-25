import * as React from "react";
import { cn } from "cn";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "min-h-11 w-full min-w-0 rounded-lg border border-border bg-surface hover:border-border-strong px-3 py-2 text-base text-foreground transition-[color,box-shadow,border-color] outline-none placeholder:text-muted focus-visible:border-focus focus-visible:ring-3 focus-visible:ring-focus/40 disabled:cursor-not-allowed disabled:opacity-55 aria-invalid:border-error aria-invalid:ring-3 aria-invalid:ring-error/20 file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
