"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { markMatchSeenAction } from "@/app/actions/signals";
import {
  JobTime,
  salaryLabel,
  workModeLabels,
} from "@/app/jobs/job-presentation";
import { JobRow } from "@/components/jobs/JobRow";
import { Badge } from "@/components/ui/badge";
import { BulletList } from "@/components/ui/bullet-list";
import { Button } from "@/components/ui/button";
import { DescriptionList } from "@/components/ui/description-list";
import { EmptyState } from "@/components/ui/empty-state";
import { RowList } from "@/components/ui/row-list";
import type { publishedSalaryRange } from "@/lib/ats/salary";
import {
  signalsPageState,
  type SignalsPageState,
} from "@/lib/domain/signals-state";

type RunStatus = "pending" | "running" | "complete" | "failed" | "superseded";

export type SignalsMatch = {
  searchRunId: string;
  jobId: string;
  title: string;
  employerName: string;
  location: string | null;
  workMode: keyof typeof workModeLabels;
  salary: ReturnType<typeof publishedSalaryRange>;
  applyUrl: string | null;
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

const WHAT_HAPPENS_NEXT = [
  "Each active search runs once a day, early morning UK time.",
  "New matches appear here, grouped by search.",
  "Jobs you dismiss or that close won’t come back.",
];
const WAYS_TO_WIDEN = [
  "Add a related role, such as Platform Engineer alongside Backend Engineer.",
  "Broaden location. Try Anywhere in the UK.",
  "Lower or remove the salary floor.",
];
const EMPTY_STATES = {
  no_searches: {
    title: "You have no active searches.",
    body: "Save a search and its new matches appear here after each daily check.",
  },
  no_matches: {
    title: "No new matches yet.",
    body: "Nothing in the hive yet. We’ll show new matches here after the next check.",
  },
  caught_up: {
    title: "You're all caught up.",
    body: "Your next scheduled check starts tomorrow.",
  },
  run_failed: {
    title: "Today's run didn't finish.",
    body: "We’ll try again at the next scheduled check. Your previous matches are still on each search.",
  },
} as const;

const sectionHeading =
  "text-section leading-tight font-extrabold tracking-[-0.02em] [overflow-wrap:anywhere]";

function matchKey({ searchRunId, jobId }: SignalsMatch): string {
  return `${searchRunId}:${jobId}`;
}

function RunNotice({ search }: { search: SignalsSearch }) {
  if (!search.completedAt) {
    return <p className="text-muted">The first run has not finished yet.</p>;
  }
  return (
    <>
      <p className="text-muted">
        Run completed <JobTime value={search.completedAt} />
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

function SearchGroup({
  search,
  onOpen,
}: {
  search: SignalsSearch;
  onOpen: (match: SignalsMatch) => void;
}) {
  const headingId = `signals-${search.savedSearchId}`;
  let newCount = 0;
  for (const match of search.matches) if (match.isNew) newCount += 1;
  return (
    <section aria-labelledby={headingId} className="grid gap-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2.5">
        <h2 id={headingId} className={sectionHeading}>
          <Link
            href={`/searches/${search.savedSearchId}`}
            className="no-underline hover:underline"
          >
            {search.name}
          </Link>
        </h2>
        <Badge tone="outline">{newCount} new</Badge>
      </div>
      <RunNotice search={search} />
      {search.matches.length > 0 && (
        <RowList className="mt-2 border-y border-divider">
          {search.matches.map((match) => (
            <JobRow
              key={matchKey(match)}
              title={match.title}
              href={`/jobs/${match.jobId}`}
              employerName={match.employerName}
              facts={[
                match.location || "Location not stated",
                workModeLabels[match.workMode],
                salaryLabel(match.salary),
              ]}
              reason={match.fitSummary}
              applyUrl={match.applyUrl}
              badges={match.isNew ? <Badge tone="gold">New</Badge> : null}
              onOpen={() => onOpen(match)}
            >
              <p className="text-[0.8125rem] text-muted">From {search.name}</p>
            </JobRow>
          ))}
        </RowList>
      )}
    </section>
  );
}

function SearchesRail({ searches }: { searches: SignalsSearch[] }) {
  const items = searches.map((search) => ({
    term: search.name,
    detail: search.completedAt ? (
      <>
        Last run <JobTime value={search.completedAt} />
      </>
    ) : (
      "Not run yet"
    ),
  }));
  return (
    <aside
      aria-labelledby="signals-searches-heading"
      className="grid content-start gap-3 lg:border-l lg:border-divider lg:pl-8"
    >
      <h2 id="signals-searches-heading" className={sectionHeading}>
        Your searches
      </h2>
      <DescriptionList items={items} />
      <Button asChild variant="secondary" className="justify-self-start">
        <Link href="/searches">Manage saved searches</Link>
      </Button>
    </aside>
  );
}

function EmptySignals({
  state,
  searches,
  onOpen,
  digestSetting,
}: {
  state: Exclude<SignalsPageState, { kind: "new_matches" }>;
  searches: SignalsSearch[];
  onOpen: (match: SignalsMatch) => void;
  digestSetting?: ReactNode;
}) {
  const { title, body } = EMPTY_STATES[state.kind];
  return (
    <div className="grid gap-8">
      <EmptyState
        title={title}
        actions={
          state.kind === "no_searches" ? (
            <Button asChild>
              <Link href="/searches/new">Create a search</Link>
            </Button>
          ) : null
        }
      >
        <p className="text-muted">{body}</p>
      </EmptyState>
      {searches.map((search) => (
        <SearchGroup
          key={search.savedSearchId}
          search={search}
          onOpen={onOpen}
        />
      ))}
      <div className="grid gap-8 sm:grid-cols-2">
        <section aria-labelledby="next-heading" className="grid gap-3">
          <h2 id="next-heading" className={sectionHeading}>
            What happens next
          </h2>
          <BulletList items={WHAT_HAPPENS_NEXT} />
        </section>
        <section aria-labelledby="widen-heading" className="grid gap-3">
          <h2 id="widen-heading" className={sectionHeading}>
            Ways to widen your search
          </h2>
          <BulletList items={WAYS_TO_WIDEN} />
          <Button asChild variant="secondary" className="justify-self-start">
            <Link href="/searches">Edit saved searches</Link>
          </Button>
        </section>
      </div>
      {digestSetting}
    </div>
  );
}

export default function SignalsView({
  searches: initialSearches,
  digestSetting,
}: {
  searches: SignalsSearch[];
  digestSetting?: ReactNode;
}) {
  const [searches, setSearches] = useState(initialSearches);
  const state = signalsPageState(searches);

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

  if (state.kind !== "new_matches" && state.kind !== "caught_up") {
    return (
      <EmptySignals
        state={state}
        searches={searches}
        onOpen={open}
        digestSetting={digestSetting}
      />
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-10">
      <div className="grid min-w-0 gap-8">
        {state.kind === "caught_up" && (
          <EmptyState title={EMPTY_STATES.caught_up.title}>
            <p className="text-muted">{EMPTY_STATES.caught_up.body}</p>
          </EmptyState>
        )}
        {searches.map((search) => (
          <SearchGroup
            key={search.savedSearchId}
            search={search}
            onOpen={open}
          />
        ))}
      </div>
      <SearchesRail searches={searches} />
    </div>
  );
}
