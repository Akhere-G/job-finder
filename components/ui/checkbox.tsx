import * as React from "react";
import { cn } from "cn";

function Checkbox({
  className,
  ...props
}: Omit<React.ComponentProps<"input">, "type">) {
  return (
    <input
      type="checkbox"
      data-slot="checkbox"
      className={cn(
        "size-6 shrink-0 accent-(--focus) aria-invalid:outline-3 aria-invalid:outline-destructive/40",
        className,
      )}
      {...props}
    />
  );
}

export { Checkbox };
