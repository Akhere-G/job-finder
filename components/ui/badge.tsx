import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.8125rem] whitespace-nowrap",
  {
    variants: {
      tone: {
        gold: "border-transparent bg-primary-soft font-bold text-foreground",
        sage: "border-transparent bg-sage font-bold text-sage-ink",
        grey: "border-transparent bg-[#ebe5d8] font-bold text-[#4a4237]",
        red: "border-transparent bg-error-wash font-bold text-error",
        outline: "border-divider bg-transparent font-semibold text-muted",
      },
    },
    defaultVariants: {
      tone: "gold",
    },
  },
);

function Badge({
  className,
  tone = "gold",
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return (
    <span
      data-slot="badge"
      data-tone={tone}
      className={cn(badgeVariants({ tone }), className)}
      {...props}
    />
  );
}

function ExampleTag({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="example-tag"
      className={cn(
        "inline-block rounded-md bg-[#ebe5d8] px-2 py-0.5 text-[0.6875rem] font-extrabold tracking-[0.08em] text-[#4a4237] uppercase",
        className,
      )}
      {...props}
    >
      Example
    </span>
  );
}

export { Badge, ExampleTag };
