import { ArrowRight, Laptop, MapPin } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import CatalogueCoverage from "@/components/catalogue/CatalogueCoverage";
import { HoneycombGround } from "@/components/home/HoneycombGround";
import { ExampleTag } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TickList } from "@/components/ui/tick-list";

const HOW_IT_WORKS_ID = "how-it-works";

const exampleResults = [
  {
    title: "Senior Backend Engineer",
    location: "Remote (UK)",
    workMode: "Remote",
    fit: "Strong fit on role, location and remote work.",
  },
  {
    title: "Backend Engineer",
    location: "London",
    workMode: "Hybrid",
    fit: "Good fit on role, location and work mode.",
  },
];

const steps = [
  {
    title: "Tell us what matters",
    body: "Roles with your years, a UK location and how you like to work.",
  },
  {
    title: "We check employers' boards",
    body: "Public Greenhouse, Lever and Ashby boards from UK tech employers, every morning.",
  },
  {
    title: "See why each role fits",
    body: "Plain-language reasons, what's missing, and when the posting was last checked.",
  },
];

const controls = [
  {
    title: "Only what you ask for.",
    body: "No salary means no salary filter. Unknowns are shown, not hidden.",
  },
  {
    title: "The employer's own posting.",
    body: "You apply on the employer's site. We never apply for you.",
  },
];

const sectionHeading =
  "text-section leading-tight font-extrabold tracking-[-0.02em]";

function ExampleResult({
  result,
  featured,
}: {
  result: (typeof exampleResults)[number];
  featured: boolean;
}) {
  return (
    <li
      className={
        featured
          ? "grid gap-1 rounded-lg border border-primary-soft bg-primary-wash px-2.5 py-3.5"
          : "grid gap-1 border-y border-divider px-2.5 py-3.5"
      }
    >
      <ExampleTag className="justify-self-start" />
      <h3 className="mt-1.5 text-row-title font-extrabold tracking-[-0.015em]">
        {result.title}
      </h3>
      <p className="font-semibold">Example employer</p>
      <p className="flex flex-wrap gap-x-3.5 gap-y-0.5 text-[0.9375rem]">
        <span className="inline-flex items-center gap-1.5">
          <MapPin aria-hidden="true" className="size-4" />
          {result.location}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Laptop aria-hidden="true" className="size-4" />
          {result.workMode}
        </span>
      </p>
      <p className="mt-1.5 text-[0.9375rem]">{result.fit}</p>
    </li>
  );
}

export default function Home() {
  return (
    <>
      <div className="relative isolate">
        <div className="site-content">
          <section className="grid items-center gap-6 pt-7 pb-5 lg:grid-cols-[1.05fr_1fr] lg:gap-9 lg:pt-11 lg:pb-7">
            <div>
              <h1 className="text-[2.1rem] leading-none font-extrabold tracking-[-0.045em] min-[375px]:text-[2.4rem] lg:text-display">
                Spend less time searching.{" "}
                <span className="underline decoration-primary decoration-8 underline-offset-[0.2em] [text-decoration-skip-ink:none]">
                  Find more worth pursuing.
                </span>
              </h1>
              <p className="mt-5.5 mb-6 max-w-[38ch] text-[1.0625rem] text-muted lg:text-xl">
                Tell us what matters. We check UK tech employers&apos; own job
                boards and explain why each role fits.
              </p>
              <div className="flex flex-wrap items-center gap-2.5">
                <Button asChild>
                  <Link href="/search">
                    Start a search
                    <ArrowRight aria-hidden="true" />
                  </Link>
                </Button>
              </div>
              <p className="mt-2.5 text-sm text-muted">
                <span>No account needed to search.</span>{" "}
                <Link
                  href={`#${HOW_IT_WORKS_ID}`}
                  className="font-semibold text-foreground underline underline-offset-4"
                >
                  See how it works
                </Link>
              </p>
              <Suspense fallback={null}>
                <CatalogueCoverage className="mt-2 max-w-[42ch] text-sm text-muted" />
              </Suspense>
            </div>

            <section
              aria-labelledby="example-results-heading"
              className="rounded-lg border border-divider bg-surface p-4.5"
            >
              <div className="flex items-center justify-between gap-3">
                <h2
                  id="example-results-heading"
                  className="text-lg font-extrabold"
                >
                  What a result looks like
                </h2>
                <ExampleTag />
              </div>
              <ul role="list" className="mt-2 grid">
                {exampleResults.map((result, index) => (
                  <ExampleResult
                    key={result.title}
                    result={result}
                    featured={index === 0}
                  />
                ))}
              </ul>
            </section>
          </section>

          <section
            id={HOW_IT_WORKS_ID}
            aria-labelledby="how-it-works-heading"
            className="scroll-mt-4 pt-7 pb-16 sm:pb-20"
          >
            <h2 id="how-it-works-heading" className={sectionHeading}>
              How it works
            </h2>
            <p className="mt-1 mb-3.5 text-muted">
              Three steps, no sign-up wall.
            </p>
            <ol
              role="list"
              className="grid gap-6 rounded-lg border border-divider bg-background/95 p-5 md:grid-cols-3 md:p-6"
            >
              {steps.map((step, index) => (
                <li key={step.title}>
                  <span
                    aria-hidden="true"
                    className="inline-flex size-9.5 items-center justify-center bg-primary font-extrabold [clip-path:polygon(25%_5%,75%_5%,100%_50%,75%_95%,25%_95%,0_50%)]"
                  >
                    {index + 1}
                  </span>
                  <h3 className="mt-2.5 mb-1 text-[1.1875rem] font-extrabold">
                    {step.title}
                  </h3>
                  <p className="text-muted">{step.body}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>
        <HoneycombGround className="absolute inset-x-0 bottom-0 -z-10 h-[180px] w-full sm:h-[230px]" />
      </div>

      <div className="site-content">
        <section
          aria-labelledby="what-you-control-heading"
          className="grid gap-x-8 gap-y-3 py-7 md:grid-cols-2"
        >
          <div>
            <h2 id="what-you-control-heading" className={sectionHeading}>
              What you control
            </h2>
            <p className="mt-1 text-muted">
              Your criteria decide the ranking — nothing else.
            </p>
          </div>
          <TickList items={controls} />
        </section>
      </div>
    </>
  );
}
