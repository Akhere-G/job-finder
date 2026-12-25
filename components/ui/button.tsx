import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { Slot } from "@radix-ui/react-slot";

const buttonVariants = cva(
  "group/button inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border text-center whitespace-nowrap no-underline transition-colors select-none active:not-aria-[haspopup]:translate-y-px disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0 aria-disabled:cursor-not-allowed aria-disabled:opacity-55 aria-disabled:active:translate-y-0 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        primary:
          "border-primary-hover bg-primary font-bold text-foreground hover:bg-primary-hover active:bg-primary-hover",
        secondary:
          "border-border bg-surface font-semibold text-foreground hover:border-border-strong hover:bg-primary-wash active:bg-primary-soft",
        ghost:
          "border-transparent bg-transparent font-semibold text-foreground hover:bg-primary-wash active:bg-primary-soft",
        quiet:
          "border-transparent bg-transparent font-semibold text-muted underline underline-offset-4 hover:text-foreground active:text-foreground",
        danger:
          "border-error bg-error font-bold text-white hover:bg-[color-mix(in_srgb,var(--error),black_15%)] active:bg-[color-mix(in_srgb,var(--error),black_25%)]",
      },
      size: {
        default: "px-4.5 text-[0.9375rem]",
        sm: "px-3 text-sm",
      },
    },
    compoundVariants: [
      { variant: "ghost", className: "px-2.5" },
      { variant: "quiet", className: "px-1" },
    ],
    defaultVariants: {
      variant: "primary",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "primary",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot : "button";

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
