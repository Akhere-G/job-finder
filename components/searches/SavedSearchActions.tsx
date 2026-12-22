"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  deleteSavedSearch,
  runSavedSearchNow,
  updateSavedSearch,
} from "./search-requests";

type SearchStatus = "active" | "paused" | "archived";
type StatusChange = { to: SearchStatus; verb: string; done: string };

const UPDATING_MESSAGE =
  "Updating your matches. You can check your previous results while you wait.";
const UNAVAILABLE_MESSAGE =
  "Couldn’t reach BuzzScout. Check your connection and try again.";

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

  async function runNow() {
    setIsBusy(true);
    setIsRunning(true);
    setMessage(UPDATING_MESSAGE);
    const outcome = await runSavedSearchNow(searchId, crypto.randomUUID());
    setIsRunning(false);
    setIsBusy(false);
    if (outcome.kind === "limited") {
      return setMessage("You’ve run this search too often. Try again later.");
    }
    if (outcome.kind === "unavailable") return setMessage(UNAVAILABLE_MESSAGE);
    setMessage(runMessage(outcome.status));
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
        variant="outline"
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
            onClick={runNow}
          >
            {isRunning ? "Running…" : "Run now"}
            <span className="sr-only"> {name}</span>
          </Button>
        )}
        {status !== "archived" && (
          <Button asChild variant="outline">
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
              variant="outline"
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
