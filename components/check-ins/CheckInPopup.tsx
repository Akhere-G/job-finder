"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import { hasPendingSavedJobsImport } from "@/components/applications/SavedJobsImport";
import { Button } from "@/components/ui/button";
import ModalDialog from "@/components/ui/modal-dialog";
import { ScoutIllustration } from "@/components/ui/scout-illustration";
import type { CheckInAnswer } from "@/lib/domain/check-ins";
import {
  CHECK_IN_OPTIONS,
  CHECK_IN_QUESTIONS,
  CHECK_IN_REACTIONS,
  checkInSince,
  type CheckInReaction,
} from "./check-in-copy";
import {
  answerCheckIn,
  loadCheckIns,
  snoozeCheckIns,
  type CheckIn,
} from "./check-in-requests";

export const CHECK_IN_REACTION_MS = 1500;
export const CHECK_IN_SLIDE_MS = 340;

const CARD_SCOUT_SIZE = 72;
const REACTION_SCOUT_SIZE = 64;
const FINAL_TITLE = "All caught up. Sweet!";
const FINAL_DETAIL =
  "Your Applications are up to date. We’ll only ask again in a week or so.";
const SAVE_FAILED = "We couldn’t save that answer. Try again.";
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

type Phase = "asking" | "answered" | "leaving";

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia(REDUCED_MOTION_QUERY).matches
  );
}

function Reaction({ reaction }: { reaction: CheckInReaction }) {
  return (
    <div className="flex min-h-24 items-center gap-3 rounded-xl bg-primary-wash p-3.5">
      <ScoutIllustration mood={reaction.mood} size={REACTION_SCOUT_SIZE} />
      <div>
        <p className="text-[1.0625rem] font-extrabold">{reaction.title}</p>
        <p className="text-sm text-muted">{reaction.detail}</p>
      </div>
    </div>
  );
}

function ProgressDots({ index, total }: { index: number; total: number }) {
  const dots: number[] = [];
  for (let dot = 0; dot < total; dot += 1) dots.push(dot);
  return (
    <span aria-hidden="true" className="flex gap-1.5">
      {dots.map((dot) => (
        <span
          key={dot}
          className={cn(
            "size-2 rounded-full",
            dot <= index ? "bg-primary-border" : "bg-divider",
          )}
        />
      ))}
    </span>
  );
}

type CardProps = {
  checkIn: CheckIn;
  position: string;
  phase: Phase;
  reaction: CheckInReaction | null;
  error: string;
  pending: boolean;
  onAnswer: (answer: CheckInAnswer) => void;
};

function CheckInCard({
  checkIn,
  position,
  phase,
  reaction,
  error,
  pending,
  onAnswer,
}: CardProps) {
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reaction) cardRef.current?.focus();
  }, [reaction]);

  return (
    <div
      ref={cardRef}
      tabIndex={-1}
      className={cn(
        "grid gap-3.5 outline-none",
        phase === "leaving" ? "check-in-leave" : "check-in-enter",
      )}
    >
      <p className="text-sm text-muted">{position}</p>
      <div className="flex items-center gap-3.5">
        <ScoutIllustration mood="searching" size={CARD_SCOUT_SIZE} />
        <div className="min-w-0">
          <h3 className="text-[1.1875rem] leading-snug font-extrabold">
            {checkIn.title}
          </h3>
          <p className="text-sm text-muted">
            {checkIn.company.name} ·{" "}
            {checkInSince(checkIn.status, checkIn.statusChangedAt, new Date())}
          </p>
        </div>
      </div>
      <p className="text-[0.9375rem] font-semibold">
        {CHECK_IN_QUESTIONS[checkIn.status]}
      </p>
      {reaction ? (
        <Reaction reaction={reaction} />
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {CHECK_IN_OPTIONS[checkIn.status].map(({ answer, label }, index) => (
            <Button
              key={answer}
              type="button"
              variant="secondary"
              className="min-h-12 whitespace-normal"
              disabled={pending}
              data-autofocus={index === 0 ? "" : undefined}
              onClick={() => onAnswer(answer)}
            >
              {label}
            </Button>
          ))}
        </div>
      )}
      {error ? (
        <p role="alert" className="text-sm text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function FinalCard({ onDone }: { onDone: () => void }) {
  return (
    <div className="check-in-enter grid gap-3.5">
      <div className="flex items-center gap-3">
        <ScoutIllustration mood="happy" size={REACTION_SCOUT_SIZE} />
        <div>
          <h3 className="text-[1.0625rem] font-extrabold">{FINAL_TITLE}</h3>
          <p className="text-sm text-muted">{FINAL_DETAIL}</p>
        </div>
      </div>
      <div className="flex justify-end">
        <Button type="button" data-autofocus="" onClick={onDone}>
          Done
        </Button>
      </div>
    </div>
  );
}

export function CheckInPopup() {
  const [checkIns, setCheckIns] = useState<CheckIn[]>([]);
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("asking");
  const [reaction, setReaction] = useState<CheckInReaction | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const viewportRef = useRef<HTMLDivElement>(null);
  const finished = index >= checkIns.length;

  useEffect(() => {
    if (hasPendingSavedJobsImport()) return;
    let cancelled = false;
    loadCheckIns().then((loaded) => {
      if (cancelled || loaded.length === 0) return;
      setCheckIns(loaded);
      setOpen(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (phase === "asking") return;
    const advance = () => {
      setIndex(index + 1);
      setPhase("asking");
      setReaction(null);
      if (index + 1 >= checkIns.length) setAnnouncement(FINAL_TITLE);
    };
    const timer = window.setTimeout(
      () => {
        if (phase === "leaving" || prefersReducedMotion()) {
          advance();
          return;
        }
        setPhase("leaving");
      },
      phase === "answered" ? CHECK_IN_REACTION_MS : CHECK_IN_SLIDE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [phase, index, checkIns.length]);

  useEffect(() => {
    if (index === 0) return;
    viewportRef.current
      ?.querySelector<HTMLElement>("[data-autofocus]")
      ?.focus();
  }, [index]);

  async function answer(checkIn: CheckIn, choice: CheckInAnswer) {
    setPending(true);
    setError("");
    const saved = await answerCheckIn(checkIn.jobId, choice);
    setPending(false);
    if (!saved) {
      setError(SAVE_FAILED);
      return;
    }
    const next = CHECK_IN_REACTIONS[choice];
    setReaction(next);
    setAnnouncement(`${next.title} ${next.detail}`);
    setPhase("answered");
  }

  function close() {
    setOpen(false);
    if (!finished) void snoozeCheckIns();
  }

  if (!open) return null;

  const current = checkIns[index];

  return (
    <ModalDialog
      title="Quick check-in"
      closeLabel="Close check-in"
      onClose={close}
    >
      <div ref={viewportRef} className="overflow-hidden">
        {current ? (
          <CheckInCard
            key={current.jobId}
            checkIn={current}
            position={`${index + 1} of ${checkIns.length}`}
            phase={phase}
            reaction={reaction}
            error={error}
            pending={pending}
            onAnswer={(choice) => answer(current, choice)}
          />
        ) : (
          <FinalCard onDone={close} />
        )}
      </div>
      <p role="status" className="sr-only">
        {announcement}
      </p>
      {current ? (
        <div className="flex items-center justify-between">
          <ProgressDots index={index} total={checkIns.length} />
          <Button type="button" variant="quiet" size="sm" onClick={close}>
            Ask me later
          </Button>
        </div>
      ) : null}
    </ModalDialog>
  );
}
