import Link from "next/link";
import { Suspense } from "react";
import CatalogueCoverage from "@/components/catalogue/CatalogueCoverage";

const exampleResults = [
  {
    title: "Backend Engineer",
    location: "Remote in the UK",
    fit: "Strong fit on role, location and remote work.",
  },
  {
    title: "Product Designer",
    location: "Bristol · Hybrid",
    fit: "Matches your design skills and hybrid preference.",
  },
];

export default function Home() {
  return (
    <div className="site-content grid items-center gap-10 py-12 sm:py-20 lg:grid-cols-[1.1fr_1fr]">
      <div>
        <h1 className="text-3xl leading-tight font-bold tracking-tight sm:text-5xl xl:text-6xl">
          Stop job hunting. <span className="block">Start matching.</span>
        </h1>
        <p className="mt-4 max-w-[42ch] text-lg text-muted">
          Tell us what matters. We&apos;ll surface UK tech roles worth your
          time.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link
            href="/search"
            className="inline-flex min-h-11 items-center rounded-md border border-(--primary-border) bg-primary px-5 font-semibold hover:bg-primary-hover"
          >
            Start a search
          </Link>
          <Link
            href="/onboarding"
            className="inline-flex min-h-11 items-center rounded-md border border-divider bg-surface px-5 font-semibold hover:bg-background"
          >
            Get started
          </Link>
          <Link
            href="/sign-in"
            className="inline-flex min-h-11 items-center px-2 font-semibold underline underline-offset-4"
          >
            Sign in
          </Link>
        </div>
        <Suspense fallback={null}>
          <CatalogueCoverage className="mt-4 max-w-[42ch] text-muted" />
        </Suspense>
      </div>

      <section
        aria-labelledby="example-results-heading"
        className="rounded-2xl border border-divider bg-accent p-4 sm:p-6"
      >
        <h2 id="example-results-heading" className="text-xl font-semibold">
          Example results
        </h2>
        <ul role="list" className="mt-4 grid gap-3">
          {exampleResults.map(({ title, location, fit }) => (
            <li
              key={title}
              className="rounded-xl border border-divider bg-surface p-4"
            >
              <p className="text-xs font-semibold tracking-wide text-muted uppercase">
                Example
              </p>
              <h3 className="mt-1 text-lg font-semibold">{title}</h3>
              <p className="text-sm text-muted">{location}</p>
              <p className="mt-2 text-sm">{fit}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
