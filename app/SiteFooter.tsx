import Link from "next/link";

const FOOTER_LINKS = [
  { label: "Privacy", href: "/privacy" },
  { label: "How it works", href: "/#how-it-works" },
  { label: "Employers we cover", href: "/employers" },
];

export default function SiteFooter() {
  return (
    <footer className="relative z-1 mt-12">
      <div className="border-divider text-muted mx-auto flex w-full max-w-[76rem] flex-wrap items-center gap-x-6 gap-y-1 border-t px-4 py-3 text-sm sm:px-8">
        <p>BuzzScout — UK tech roles from employers’ own job boards.</p>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5">
          {FOOTER_LINKS.map(({ label, href }) => (
            <Link
              key={href}
              href={href}
              className="hover:text-foreground inline-flex min-h-11 items-center rounded-md underline underline-offset-4"
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
