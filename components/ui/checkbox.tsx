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
        "size-5 shrink-0 cursor-pointer accent-(--focus) disabled:cursor-not-allowed disabled:opacity-55 aria-invalid:outline-3 aria-invalid:outline-offset-2 aria-invalid:outline-error/40",
        className,
      )}
      {...props}
    />
  );
}

export { Checkbox };
