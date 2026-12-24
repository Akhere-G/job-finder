import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy",
  description:
    "How BuzzScout handles searches, accounts, matching and email digests.",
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
          Effective <time dateTime="2026-12-24">24 December 2026</time>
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
              <dt className="font-semibold">Account and profile</dt>
              <dd>
                If you create an account we use your email address and sign-in
                details to sign you in, verify your email and recover your
                account, and your profile and saved searches to match vacancies
                to your experience and preferences. We keep them until you
                delete your account. Search results are kept for 90 days, with
                the latest result of each search kept while that search exists.
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Embeddings</dt>
              <dd>
                To compare jobs with your profile and searches we create an
                embedding: a list of numbers that represents the meaning of some
                text. For you, that text is your profile summary, skills and
                years of experience, and your search criteria. Before it is sent
                we remove your name as it appears on your account, email
                addresses, links and phone numbers, and we never send account
                credentials or CV files. Please keep other personal details out
                of your profile summary. We keep embeddings until the text
                changes or you delete your account.
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Email digests</dt>
              <dd>
                Email digests are optional. Resend sends digests only to a
                verified email address that has opted in, at most one a day for
                each active search with email alerts on, listing only jobs you
                have not been sent before. Digest history is kept for 90 days:
                it records which jobs were included and whether the email was
                sent, not the email itself.
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Jobs</dt>
              <dd>
                Job details come from public employer job boards. A job&rsquo;s
                description and embedding are cleared 90 days after the job
                closes.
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
            interests. Our lawful basis for account features is contract.
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-xl font-semibold">
            Who processes the information
          </h2>
          <p>
            For the beta, Google Cloud hosts BuzzScout in Belgium and provides
            request logging. Neon stores the jobs catalogue and account data in
            the UK. Upstash holds the rate-limit counters. Resend sends account
            emails and digests. Where you use Google sign-in, Google processes
            that sign-in under its privacy terms.
          </p>
          <p className="mt-3">
            Amazon Web Services runs the daily matching and digest emails in the
            London region. Its workflow history and queue messages only record
            IDs, never your profile, criteria or email address. Amazon Bedrock
            in the London region creates embeddings from job text and the
            limited career text described above; it does not store that text or
            use it to train models.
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
            You can edit your profile, manage your searches and delete your
            account in Settings. You can turn email digests off in Settings,
            turn off email alerts for one search on its page, or use the
            unsubscribe link in each email. Pausing or archiving a search stops
            its digests.
          </p>
          <p className="mt-3">
            We update this notice when our use of your information changes.
          </p>
        </section>
      </div>
    </article>
  );
}
