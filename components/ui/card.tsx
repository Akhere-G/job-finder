import * as React from "react";
import { cn } from "cn";

function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card"
      className={cn(
        "rounded-lg border border-divider bg-surface p-4 sm:p-5",
        className,
      )}
      {...props}
    />
  );
}

export { Card };
