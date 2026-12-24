import Link from "next/link";
import { JobTime } from "@/app/jobs/job-presentation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import type { SearchCriteria } from "@/lib/search/criteria";
import { summariseCriteria } from "@/lib/searches/criteria-summary";
import { topMatches } from "./match-count";
import { SavedSearchActions } from "./SavedSearchActions";
import { SearchStatusBadge } from "./SearchStatusBadge";

export type ListedSearch = {
  id: string;
  name: string;
  status: "active" | "paused" | "archived";
  alertsEnabled: boolean;
  criteria: SearchCriteria;
  latestRun: {
    status: string;
    completedAt: string | null;
    resultCount: number | null;
    partialCoverage: boolean;
  } | null;
};

function LastRun({ latestRun }: Pick<ListedSearch, "latestRun">) {
  if (!latestRun?.completedAt) return <>Not run yet</>;
  return (
    <>
      Last run <JobTime value={latestRun.completedAt} /> ·{" "}
      {topMatches(latestRun.resultCount ?? 0)}
      {latestRun.partialCoverage && (
        <> · Some employers couldn’t be checked for this run.</>
      )}
    </>
  );
}

function SearchRow({ search }: { search: ListedSearch }) {
  const [roles, ...rest] = summariseCriteria(search.criteria);
  return (
    <li className="grid gap-2.5 border-t border-divider px-4 py-4.5 last:border-b sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <h3 className="text-row-title font-extrabold tracking-[-0.015em] [overflow-wrap:anywhere]">
            <Link
              href={`/searches/${search.id}`}
              className="no-underline hover:underline"
            >
              {search.name}
            </Link>
          </h3>
          <SearchStatusBadge status={search.status} />
          {search.alertsEnabled && (
            <Badge tone="outline">Email digest on</Badge>
          )}
        </div>
        <p className="mt-1 [overflow-wrap:anywhere]">{roles}</p>
        {rest.length > 0 && (
          <p className="mt-0.5 text-sm text-muted [overflow-wrap:anywhere]">
            {rest.join(" · ")}
          </p>
        )}
        <p className="mt-1.5 text-[0.8125rem] text-muted">
          <LastRun latestRun={search.latestRun} />
        </p>
      </div>
      <SavedSearchActions
        searchId={search.id}
        name={search.name}
        status={search.status}
        layout="list"
      />
    </li>
  );
}

export function SavedSearchList({ searches }: { searches: ListedSearch[] }) {
  const current = searches.filter(({ status }) => status !== "archived");
  const archived = searches.filter(({ status }) => status === "archived");

  if (searches.length === 0) {
    return (
      <EmptyState
        title="No saved searches yet."
        actions={
          <Button asChild>
            <Link href="/searches/new">Create a search</Link>
          </Button>
        }
      >
        <p className="text-muted">
          Save a search to get matches without filling the form again.
        </p>
      </EmptyState>
    );
  }

  return (
    <div className="grid gap-5">
      {current.length > 0 && (
        <ul role="list" aria-label="Saved searches">
          {current.map((search) => (
            <SearchRow key={search.id} search={search} />
          ))}
        </ul>
      )}
      {archived.length > 0 && (
        <details className="border-t border-divider pt-2">
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-bold">
            Archived ({archived.length})
          </summary>
          <ul role="list" aria-label="Archived searches">
            {archived.map((search) => (
              <SearchRow key={search.id} search={search} />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
