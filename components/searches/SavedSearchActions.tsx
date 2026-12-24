"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  deleteSavedSearch,
  runSavedSearchNow,
  updateSavedSearch,
} from "./search-requests";
import { isUnfinished, waitForRun } from "./wait-for-run";

type SearchStatus = "active" | "paused" | "archived";
type StatusChange = { to: SearchStatus; verb: string; done: string };

const UPDATING_MESSAGE =
  "Updating your matches. You can check your previous results while you wait.";
const UNAVAILABLE_MESSAGE =
  "Couldn’t reach BuzzScout. Check your connection and try again.";
const NOT_STARTED_MESSAGE = "We couldn’t start this run. Try again.";

const PAUSE: StatusChange = { to: "paused", verb: "pause", done: "paused" };
const RESUME: StatusChange = { to: "active", verb: "resume", done: "resumed" };
const ARCHIVE: StatusChange = {
  to: "archived",
  verb: "archive",
  done: "archived",
};
const RESTORE: StatusChange = {
  to: "active",
  verb: "restore",
  done: "restored",
};

function runMessage(status: string): string {
  if (status === "complete") return "Results are ready.";
  if (status === "failed") {
    return "We couldn’t finish this run. Try again later.";
  }
  return "Your results are still being prepared.";
}

export function SavedSearchActions({
  searchId,
  name,
  status,
}: {
  searchId: string;
  name: string;
  status: SearchStatus;
}) {
  const router = useRouter();
  const [isBusy, setIsBusy] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [message, setMessage] = useState("");
  const [retryKey, setRetryKey] = useState<string | null>(null);
  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  function finishRunning(text: string) {
    setIsRunning(false);
    setIsBusy(false);
    setMessage(text);
  }

  async function runNow(idempotencyKey: string) {
    setIsBusy(true);
    setIsRunning(true);
    setRetryKey(null);
    setMessage(UPDATING_MESSAGE);
    const outcome = await runSavedSearchNow(searchId, idempotencyKey);
    if (outcome.kind === "limited") {
      return finishRunning(
        "You’ve run this search too often. Try again later.",
      );
    }
    if (outcome.kind === "unavailable") {
      return finishRunning(UNAVAILABLE_MESSAGE);
    }
    if (!outcome.dispatched) {
      setRetryKey(idempotencyKey);
      return finishRunning(NOT_STARTED_MESSAGE);
    }
    const status = isUnfinished(outcome.status)
      ? await waitForRun(searchId, outcome.runId, () => !isMounted.current)
      : outcome.status;
    if (!isMounted.current) return;
    finishRunning(runMessage(status ?? "pending"));
    router.refresh();
  }

  async function changeStatus({ to, verb, done }: StatusChange) {
    setIsBusy(true);
    setMessage(to === "active" ? UPDATING_MESSAGE : "");
    const outcome = await updateSavedSearch(searchId, { status: to });
    setIsBusy(false);
    if (outcome.kind !== "saved") {
      return setMessage(`Couldn’t ${verb} ${name}. Try again.`);
    }
    setMessage(`${name} ${done}.`);
    router.refresh();
  }

  async function confirmDelete() {
    setIsBusy(true);
    const deleted = await deleteSavedSearch(searchId);
    setIsBusy(false);
    if (!deleted) {
      setIsConfirmingDelete(false);
      return setMessage(`Couldn’t delete ${name}. Try again.`);
    }
    router.push("/searches");
    router.refresh();
  }

  function statusButton(change: StatusChange) {
    const label = change.verb[0].toUpperCase() + change.verb.slice(1);
    return (
      <Button
        key={change.verb}
        type="button"
        variant="secondary"
        disabled={isBusy}
        onClick={() => changeStatus(change)}
      >
        {label}
        <span className="sr-only"> {name}</span>
      </Button>
    );
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {status === "active" && (
          <Button
            type="button"
            className="border-(--primary-border)"
            disabled={isBusy}
            onClick={() => runNow(crypto.randomUUID())}
          >
            {isRunning ? "Running…" : "Run now"}
            <span className="sr-only"> {name}</span>
          </Button>
        )}
        {status === "active" && retryKey && (
          <Button
            type="button"
            variant="secondary"
            disabled={isBusy}
            onClick={() => runNow(retryKey)}
          >
            Try again<span className="sr-only"> running {name}</span>
          </Button>
        )}
        {status !== "archived" && (
          <Button asChild variant="secondary">
            <Link href={`/searches/${searchId}#edit`}>
              Edit<span className="sr-only"> {name}</span>
            </Link>
          </Button>
        )}
        {status === "active" && statusButton(PAUSE)}
        {status === "paused" && statusButton(RESUME)}
        {status !== "archived" && statusButton(ARCHIVE)}
        {status === "archived" && statusButton(RESTORE)}
        {status === "archived" && !isConfirmingDelete && (
          <Button
            type="button"
            variant="ghost"
            className="underline underline-offset-4"
            disabled={isBusy}
            onClick={() => setIsConfirmingDelete(true)}
          >
            Delete…<span className="sr-only"> {name}</span>
          </Button>
        )}
      </div>
      {isConfirmingDelete && (
        <div
          role="group"
          aria-label={`Delete ${name}`}
          className="grid gap-2 rounded-lg border border-divider bg-surface p-3"
        >
          <p>
            Delete {name}? Its runs and results are removed. This can’t be
            undone.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={isBusy} onClick={confirmDelete}>
              Delete search
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsConfirmingDelete(false)}
            >
              Keep search
            </Button>
          </div>
        </div>
      )}
      <p role="status" className="text-sm text-muted [overflow-wrap:anywhere]">
        {message}
      </p>
    </div>
  );
}
