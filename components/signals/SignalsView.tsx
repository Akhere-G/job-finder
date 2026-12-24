"use client";

import Link from "next/link";
import { useState } from "react";
import { markMatchSeenAction } from "@/app/actions/signals";
import { JobTime } from "@/app/jobs/job-presentation";
import { Button } from "@/components/ui/button";
import { signalsPageState } from "@/lib/domain/signals-state";

type RunStatus = "pending" | "running" | "complete" | "failed" | "superseded";

export type SignalsMatch = {
  searchRunId: string;
  jobId: string;
  title: string;
  employerName: string;
  fitSummary: string;
  isNew: boolean;
};

export type SignalsSearch = {
  savedSearchId: string;
  name: string;
  completedAt: string | null;
  newestRunStatus: RunStatus | null;
  matches: SignalsMatch[];
};

const CAUGHT_UP =
  "You're all caught up. Your next scheduled check starts tomorrow.";

function matchKey({ searchRunId, jobId }: SignalsMatch): string {
  return `${searchRunId}:${jobId}`;
}

function newMatchesLabel(count: number): string {
  return `${count} new ${count === 1 ? "match" : "matches"}`;
}

function RunNotice({ search }: { search: SignalsSearch }) {
  if (!search.completedAt) {
    return <p className="text-muted">The first run has not finished yet.</p>;
  }
  return (
    <>
      <p className="text-muted">
        Last run <JobTime value={search.completedAt} />
      </p>
      {search.newestRunStatus === "failed" && (
        <p>
          The latest run failed. These are the results from the last run that
          finished.
        </p>
      )}
      {(search.newestRunStatus === "pending" ||
        search.newestRunStatus === "running") && (
        <p>A new run is in progress.</p>
      )}
    </>
  );
}

function PageSummary({ searches }: { searches: SignalsSearch[] }) {
  const state = signalsPageState(searches);
  if (state.kind === "no_searches") {
    return (
      <div className="grid gap-3">
        <p>You have no active searches.</p>
        <Button asChild className="w-fit border-(--primary-border) px-4">
          <Link href="/searches/new">Create a search</Link>
        </Button>
      </div>
    );
  }
  if (state.kind === "no_matches") return <p>No new matches yet.</p>;
  if (state.kind === "caught_up") return <p>{CAUGHT_UP}</p>;
  if (state.kind === "run_failed") {
    return (
      <div className="grid gap-1">
        <p className="font-semibold">Today&apos;s run didn&apos;t finish.</p>
        <p>
          We&apos;ll try again at the next scheduled check. Your previous
          matches are still on each search.
        </p>
      </div>
    );
  }
  return <p className="font-semibold">{newMatchesLabel(state.newCount)}</p>;
}

export default function SignalsView({
  searches: initialSearches,
}: {
  searches: SignalsSearch[];
}) {
  const [searches, setSearches] = useState(initialSearches);

  function open(opened: SignalsMatch) {
    if (!opened.isNew) return;
    void markMatchSeenAction({
      searchRunId: opened.searchRunId,
      jobId: opened.jobId,
    });
    setSearches((current) =>
      current.map((search) => ({
        ...search,
        matches: search.matches.map((match) =>
          matchKey(match) === matchKey(opened)
            ? { ...match, isNew: false }
            : match,
        ),
      })),
    );
  }

  return (
    <div className="mt-6 grid gap-8">
      <PageSummary searches={searches} />
      {searches.map((search) => (
        <section
          key={search.savedSearchId}
          aria-labelledby={`signals-${search.savedSearchId}`}
          className="grid gap-3 border-t border-divider pt-6"
        >
          <h2
            id={`signals-${search.savedSearchId}`}
            className="text-2xl leading-tight font-bold [overflow-wrap:anywhere]"
          >
            <Link
              href={`/searches/${search.savedSearchId}`}
              className="underline-offset-4 hover:underline"
            >
              {search.name}
            </Link>
          </h2>
          <RunNotice search={search} />
          {search.matches.length > 0 && (
            <ul className="divide-y divide-divider" role="list">
              {search.matches.map((match) => (
                <li key={matchKey(match)} className="grid gap-1 py-3">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Link
                      href={`/jobs/${match.jobId}`}
                      prefetch={false}
                      onClick={() => open(match)}
                      className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4 [overflow-wrap:anywhere]"
                    >
                      {match.title}
                    </Link>
                    {match.isNew && (
                      <strong className="rounded-sm border border-(--primary-border) px-1.5 text-sm">
                        New
                      </strong>
                    )}
                  </div>
                  <p className="text-muted">{match.employerName}</p>
                  <p>{match.fitSummary}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
