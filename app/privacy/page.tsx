import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy",
  description:
    "How BuzzScout handles guest searches and browser-local saved jobs.",
  robots: { index: false, follow: false },
};

export default function PrivacyPage() {
  return (
    <article className="site-content max-w-3xl py-10 sm:py-16">
      <header className="border-b border-divider pb-6">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
          Privacy
        </h1>
        <p className="mt-3 text-muted">
          Effective <time dateTime="2026-12-13">13 December 2026</time>
        </p>
      </header>

      <div className="grid gap-8 pt-6 leading-relaxed">
        <section>
          <h2 className="mb-2 text-xl font-semibold">Who we are</h2>
          <p>
            BuzzScout is the data controller. We help people aged 16 or over
            find UK tech roles from selected public employer job boards.
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-xl font-semibold">What we use</h2>
          <dl className="grid gap-4">
            <div>
              <dt className="font-semibold">Guest search</dt>
              <dd>
                We process your criteria to show results for your request. The
                search and results links can include your criteria, so they can
                stay in your browser history or be seen by anyone you share a
                link with.
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Saved jobs</dt>
              <dd>
                Jobs you save stay in this browser until you remove them from{" "}
                <Link href="/saved" className="underline underline-offset-4">
                  Saved jobs
                </Link>{" "}
                or clear your site data. The guest service uses no cookies or
                analytics.
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Technical information</dt>
              <dd>
                Google Cloud request logs help us diagnose faults and keep the
                service secure. The logs may include the requested URL, your IP
                address and browser information. We keep them for 30 days. To
                limit repeated searches, BuzzScout sends Upstash a keyed hash of
                your IP address. Upstash deletes the associated counters within
                24 hours.
              </dd>
            </div>
          </dl>
          <p className="mt-4">
            Our lawful basis for running and securing the service is legitimate
            interests.
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-xl font-semibold">
            Who processes the information
          </h2>
          <p>
            For the beta, Google Cloud hosts BuzzScout in Belgium and provides
            request logging. Neon stores the public jobs catalogue in the UK.
            Upstash holds the search rate-limit counters.
          </p>
          <p className="mt-3">
            If you follow a job’s apply link, the employer or job board handles
            the information you give them under their own privacy notice.
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-xl font-semibold">
            Your choices and rights
          </h2>
          <p>
            You have the right to object to how we use your personal information
            on the basis of legitimate interests.
          </p>
          <p className="mt-3">
            You can also ask to access, correct or delete your personal
            information, or restrict its use, where those rights apply. To make
            a request or ask a privacy question, email{" "}
            <a
              href="mailto:101akhere5@gmail.com"
              className="wrap-anywhere underline underline-offset-4"
            >
              101akhere5@gmail.com
            </a>
            .
          </p>
          <p className="mt-3">
            You can also complain to the{" "}
            <a
              href="https://ico.org.uk/make-a-complaint/"
              className="underline underline-offset-4"
            >
              Information Commissioner’s Office
            </a>
            .
          </p>
          <p className="mt-3">
            We update this notice when our use of your information changes.
          </p>
        </section>
      </div>
    </article>
  );
}
