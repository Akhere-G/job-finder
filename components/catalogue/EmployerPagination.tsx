import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageCard } from "@/components/ui/page-card";

export function EmployerPagination({
  label,
  page,
  pageCount,
  hrefFor,
}: {
  label: string;
  page: number;
  pageCount: number;
  hrefFor: (page: number) => string;
}) {
  if (pageCount <= 1) return null;

  return (
    <PageCard className="mt-6 sm:p-4.5">
      <nav
        aria-label={label}
        className="flex flex-wrap items-center justify-between gap-3"
      >
        {page > 1 ? (
          <Button asChild variant="secondary">
            <Link href={hrefFor(page - 1)}>Previous page</Link>
          </Button>
        ) : (
          <span />
        )}
        <p className="text-sm font-semibold">
          Page {page} of {pageCount}
        </p>
        {page < pageCount ? (
          <Button asChild variant="secondary">
            <Link href={hrefFor(page + 1)}>Next page</Link>
          </Button>
        ) : (
          <span />
        )}
      </nav>
    </PageCard>
  );
}
