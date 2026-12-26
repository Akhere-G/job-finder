import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { DirectoryQuery } from "@/lib/domain/employer-browse";
import { directoryHref } from "@/lib/search/employer-directory-query";

export function EmployerPagination({
  query,
  page,
  pageCount,
}: {
  query: DirectoryQuery;
  page: number;
  pageCount: number;
}) {
  if (pageCount <= 1) return null;

  return (
    <nav
      aria-label="Employer pages"
      className="mt-6 flex flex-wrap items-center justify-between gap-3"
    >
      {page > 1 ? (
        <Button asChild variant="secondary">
          <Link href={directoryHref({ ...query, page: page - 1 })}>
            Previous page
          </Link>
        </Button>
      ) : (
        <span />
      )}
      <p className="text-sm text-muted">
        Page {page} of {pageCount}
      </p>
      {page < pageCount ? (
        <Button asChild variant="secondary">
          <Link href={directoryHref({ ...query, page: page + 1 })}>
            Next page
          </Link>
        </Button>
      ) : (
        <span />
      )}
    </nav>
  );
}
