import type { ReactNode } from "react";
import { BeeMark } from "@/components/ui/bee-mark";

const AUTH_MARK_SIZE = 44;

export const AUTH_TITLE_CLASS =
  "mb-2 text-[1.75rem] leading-[1.1] font-extrabold tracking-[-0.03em] sm:text-[2.25rem]";

export const AUTH_LEDE_CLASS = "mb-5 text-[1.0625rem] text-muted";

export default function AuthPage({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return (
    <div className="site-content max-w-120 py-6 sm:py-10">
      <div className="mb-3.5">
        <BeeMark size={AUTH_MARK_SIZE} />
      </div>
      {title && <h1 className={AUTH_TITLE_CLASS}>{title}</h1>}
      {children}
    </div>
  );
}
