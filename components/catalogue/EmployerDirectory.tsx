import Link from "next/link";
import { connection } from "next/server";
import {
  loadEmployerDirectory,
  type EmployerDirectoryView,
} from "@/app/actions/coverage";
import { JobTime } from "@/app/jobs/job-presentation";
import { Card } from "@/components/ui/card";
import { SectionRow } from "@/components/ui/section-row";
import { EMPLOYERS_PATH } from "./CoverageLine";
import { logCoverageFailure } from "./log-coverage-failure";

function httpsHref(url: string | null): string | null {
  if (!url || !URL.canParse(url)) return null;
  const parsed = new URL(url);
  return parsed.protocol === "https:" ? parsed.href : null;
}

function openRolesLabel(count: number): string {
  if (count === 0) return "No open UK roles right now";
  return `${count} open UK ${count === 1 ? "role" : "roles"}`;
}

function EmployerName({ name, websiteUrl }: EmployerDirectoryView) {
  const href = httpsHref(websiteUrl);
  if (!href) return name;
  return (
    <a
      href={href}
      rel="noopener noreferrer"
      className="underline underline-offset-4"
    >
      {name}
    </a>
  );
}

function EmployerRow({ employer }: { employer: EmployerDirectoryView }) {
  return (
    <li>
      <SectionRow heading={<EmployerName {...employer} />}>
        <p className="font-semibold">
          {openRolesLabel(employer.openUkJobCount)}
        </p>
        <p className="text-muted">
          {employer.lastCheckedAt ? (
            <>
              Checked <JobTime value={employer.lastCheckedAt} />
            </>
          ) : (
            "Not checked yet"
          )}
        </p>
      </SectionRow>
    </li>
  );
}

async function readDirectory(): Promise<EmployerDirectoryView[] | null> {
  try {
    return await loadEmployerDirectory();
  } catch (error) {
    logCoverageFailure(error);
    return null;
  }
}

export default async function EmployerDirectory() {
  await connection();
  const employers = await readDirectory();

  if (!employers) {
    return (
      <Card>
        <p role="status">We couldn&apos;t load the employer list. Try again.</p>
        <Link
          href={EMPLOYERS_PATH}
          className="inline-flex min-h-11 items-center underline underline-offset-4"
        >
          Try again
        </Link>
      </Card>
    );
  }

  if (employers.length === 0) {
    return <Card>No employers are being searched right now.</Card>;
  }

  return (
    <>
      <p className="mb-6 text-muted">
        BuzzScout searches the public job boards of these {employers.length} UK
        tech employers.
      </p>
      <ul role="list" aria-label="Employers">
        {employers.map((employer) => (
          <EmployerRow key={employer.employerId} employer={employer} />
        ))}
      </ul>
    </>
  );
}
