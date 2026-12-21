import Link from "next/link";
import type { ReactNode } from "react";

export default function TextLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center text-foreground underline underline-offset-4"
    >
      {children}
    </Link>
  );
}
