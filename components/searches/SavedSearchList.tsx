import Link from "next/link";
import { JobTime } from "@/app/jobs/job-presentation";
import type { SearchCriteria } from "@/lib/search/criteria";
import { summariseCriteria } from "@/lib/searches/criteria-summary";
import { SavedSearchActions } from "./SavedSearchActions";

export type ListedSearch = {
  id: string;
  name: string;
  status: "active" | "paused" | "archived";
  criteria: SearchCriteria;
  latestRun: {
    status: string;
    completedAt: string | null;
    resultCount: number | null;
    partialCoverage: boolean;
  } | null;
};

const STATUS_LABELS = {
  active: "Active",
  paused: "Paused",
  archived: "Archived",
} as const;

function LastRun({ latestRun }: Pick<ListedSearch, "latestRun">) {
  if (!latestRun?.completedAt) {
    return <span>Not run yet</span>;
  }
  const count = latestRun.resultCount ?? 0;
  return (
    <>
      <span>
        Last run <JobTime value={latestRun.completedAt} />
      </span>
      <span>
        {count} {count === 1 ? "result" : "results"}
      </span>
      {latestRun.partialCoverage && (
        <span>Some employers couldn’t be checked just now.</span>
      )}
    </>
  );
}

function SearchCard({ search }: { search: ListedSearch }) {
  return (
    <li className="grid gap-3 rounded-xl border border-divider bg-surface p-4 sm:p-6">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-xl leading-tight font-bold [overflow-wrap:anywhere]">
          <Link
            className="inline-flex min-h-11 items-center underline underline-offset-4"
            href={`/searches/${search.id}`}
          >
            {search.name}
          </Link>
        </h2>
        <span className="rounded-full border border-divider px-2 text-sm font-semibold">
          {STATUS_LABELS[search.status]}
        </span>
      </div>
      <p className="text-muted [overflow-wrap:anywhere]">
        {summariseCriteria(search.criteria).join(" · ")}
      </p>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
        <LastRun latestRun={search.latestRun} />
      </p>
      <SavedSearchActions
        searchId={search.id}
        name={search.name}
        status={search.status}
      />
    </li>
  );
}

export function SavedSearchList({ searches }: { searches: ListedSearch[] }) {
  const current = searches.filter(({ status }) => status !== "archived");
  const archived = searches.filter(({ status }) => status === "archived");

  if (searches.length === 0) {
    return (
      <div className="grid justify-items-center gap-2 rounded-xl border border-divider bg-surface px-4 py-8 text-center sm:py-12">
        <h2 className="text-xl font-bold">No saved searches yet.</h2>
        <p className="max-w-sm text-muted">
          Save a search to see its latest matches here.
        </p>
        <Link
          className="mt-3 inline-flex min-h-11 items-center rounded-md border border-(--primary-border) px-4 font-semibold"
          href="/searches/new"
        >
          Create a search
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      {current.length > 0 && (
        <ul className="grid gap-4" role="list" aria-label="Saved searches">
          {current.map((search) => (
            <SearchCard key={search.id} search={search} />
          ))}
        </ul>
      )}
      {archived.length > 0 && (
        <details>
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold">
            Archived searches ({archived.length})
          </summary>
          <ul
            className="mt-3 grid gap-4"
            role="list"
            aria-label="Archived searches"
          >
            {archived.map((search) => (
              <SearchCard key={search.id} search={search} />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
