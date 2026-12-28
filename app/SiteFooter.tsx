import Link from "next/link";
import { HoneycombGround } from "@/components/ui/honeycomb-ground";

const FOOTER_LINKS = [
  { label: "Privacy", href: "/privacy" },
  { label: "How it works", href: "/#how-it-works" },
  { label: "Employers we cover", href: "/employers" },
];

export default function SiteFooter() {
  return (
    <footer className="relative pt-40 sm:pt-60">
      <HoneycombGround className="pointer-events-none absolute bottom-0 left-0 -z-1 block h-[420px] w-full sm:h-[720px]" />
      <div className="relative bg-primary text-foreground">
        <div className="mx-auto flex w-full max-w-[76rem] flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3 text-sm font-bold sm:px-8">
          <p>BuzzScout — UK tech roles from employers’ own job boards.</p>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-5">
            {FOOTER_LINKS.map(({ label, href }) => (
              <Link
                key={href}
                href={href}
                className="inline-flex min-h-11 items-center rounded-md underline underline-offset-4 hover:decoration-2"
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </footer>
  );
}
