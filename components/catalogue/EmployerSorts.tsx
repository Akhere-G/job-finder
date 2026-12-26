import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  DIRECTORY_SORTS,
  type DirectoryQuery,
  type DirectorySort,
} from "@/lib/domain/employer-browse";
import { directoryHref } from "@/lib/search/employer-directory-query";

const SORT_LABELS = {
  name: "A–Z",
  roles: "Most open roles",
  recent: "Recently hiring",
  pay: "Highest pay",
  remote: "Most remote roles",
  size: "Largest first",
} satisfies Record<DirectorySort, string>;

export function EmployerSorts({ query }: { query: DirectoryQuery }) {
  return (
    <nav aria-label="Sort employers" className="flex flex-wrap gap-2">
      {DIRECTORY_SORTS.map((sort) => {
        const current = sort === query.sort;
        return (
          <Button
            key={sort}
            asChild
            size="sm"
            variant={current ? "primary" : "secondary"}
          >
            <Link
              href={directoryHref({ ...query, sort, page: 1 })}
              aria-current={current ? "true" : undefined}
            >
              {SORT_LABELS[sort]}
            </Link>
          </Button>
        );
      })}
    </nav>
  );
}
