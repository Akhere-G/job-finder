import type { ReactNode } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const bannerVariants = cva(
  "flex items-start gap-3 rounded-lg border border-l-[5px] border-divider px-4 py-3 [overflow-wrap:anywhere]",
  {
    variants: {
      tone: {
        notice: "border-l-primary-border bg-primary-wash",
        info: "border-l-focus bg-accent",
        error: "border-l-error bg-error-wash",
      },
    },
    defaultVariants: { tone: "notice" },
  },
);

type BannerProps = VariantProps<typeof bannerVariants> & {
  role?: "status" | "alert" | null;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
};

function Banner({ tone, role, actions, className, children }: BannerProps) {
  return (
    <div
      data-slot="banner"
      role={
        role === null
          ? undefined
          : (role ?? (tone === "error" ? "alert" : "status"))
      }
      className={cn(bannerVariants({ tone }), className)}
    >
      <div className="min-w-0">
        <div>{children}</div>
        {actions ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            {actions}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export { Banner };
