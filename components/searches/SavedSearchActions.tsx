"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import {
  deleteSavedSearch,
  runSavedSearchNow,
  updateSavedSearch,
} from "./search-requests";
import { isUnfinished, waitForRun } from "./wait-for-run";

type SearchStatus = "active" | "paused" | "archived";
type ButtonVariant = "primary" | "secondary" | "ghost";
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
  layout = "detail",
}: {
  searchId: string;
  name: string;
  status: SearchStatus;
  layout?: "list" | "detail";
}) {
  const isList = layout === "list";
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
        "You’ve used Run now 10 times this hour. Try again later.",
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

  function statusButton(change: StatusChange, variant: ButtonVariant) {
    const label = change.verb[0].toUpperCase() + change.verb.slice(1);
    return (
      <Button
        key={change.verb}
        type="button"
        variant={variant}
        size={isList ? "sm" : "default"}
        disabled={isBusy}
        onClick={() => changeStatus(change)}
      >
        {label}
        <span className="sr-only"> {name}</span>
      </Button>
    );
  }

  const size = isList ? "sm" : "default";

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {status === "active" && (
          <Button
            type="button"
            variant={isList ? "secondary" : "primary"}
            size={size}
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
            size={size}
            disabled={isBusy}
            onClick={() => runNow(retryKey)}
          >
            Try again<span className="sr-only"> running {name}</span>
          </Button>
        )}
        {status === "active" &&
          statusButton(PAUSE, isList ? "ghost" : "secondary")}
        {status === "paused" &&
          statusButton(RESUME, isList ? "secondary" : "primary")}
        {!isList && status !== "archived" && statusButton(ARCHIVE, "ghost")}
        {status === "archived" && statusButton(RESTORE, "secondary")}
        {!isList && !isConfirmingDelete && (
          <Button
            type="button"
            variant="ghost"
            disabled={isBusy}
            onClick={() => setIsConfirmingDelete(true)}
          >
            Delete<span className="sr-only"> {name}</span>
          </Button>
        )}
        {isList && (
          <Link
            href={`/searches/${searchId}`}
            className="inline-flex min-h-11 items-center gap-1.5 font-bold underline decoration-primary-border decoration-2 underline-offset-4"
          >
            Open<span className="sr-only"> {name}</span>
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        )}
      </div>
      {isConfirmingDelete && (
        <Banner
          tone="error"
          role={null}
          actions={
            <>
              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={isBusy}
                onClick={confirmDelete}
              >
                Delete search
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setIsConfirmingDelete(false)}
              >
                Keep it
              </Button>
            </>
          }
        >
          <p>Delete “{name}” and its run history? This can’t be undone.</p>
        </Banner>
      )}
      <p role="status" className="text-sm [overflow-wrap:anywhere]">
        {message}
      </p>
    </div>
  );
}
