import Link from "next/link";
import { JobTime } from "@/app/jobs/job-presentation";
import { EMPLOYERS_PATH } from "@/lib/search/employer-directory-query";

export function CoverageLink({ employerCount }: { employerCount: number }) {
  const noun = employerCount === 1 ? "employer" : "employers";
  return (
    <Link
      href={EMPLOYERS_PATH}
      className="text-foreground underline underline-offset-4"
    >
      {employerCount} UK tech {noun}
    </Link>
  );
}

export function CoverageLine({
  employerCount,
  checkedAt,
  as: Element = "p",
  className,
}: {
  employerCount: number;
  checkedAt: string | null;
  as?: "p" | "span";
  className?: string;
}) {
  if (employerCount === 0) return null;

  return (
    <Element className={className}>
      Searching <CoverageLink employerCount={employerCount} />
      {checkedAt ? (
        <>
          , checked <JobTime value={checkedAt} />.
        </>
      ) : (
        "."
      )}
    </Element>
  );
}
