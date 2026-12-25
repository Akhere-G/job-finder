"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { PageCard } from "@/components/ui/page-card";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { StateBlock } from "@/components/ui/state-block";
import ProfileForm from "./ProfileForm";
import {
  loadProfile,
  type LoadOutcome,
  type StoredProfile,
} from "./profile-requests";

const SKELETON_ROWS = 6;

type EditorState =
  | { kind: "loading" }
  | { kind: "unavailable" }
  | { kind: "empty" }
  | { kind: "ready"; profile: StoredProfile | null; key: number };

function toEditorState(outcome: LoadOutcome, key: number): EditorState {
  if (outcome.kind === "loaded") {
    return { kind: "ready", profile: outcome.profile, key };
  }
  if (outcome.kind === "missing") return { kind: "empty" };
  return { kind: "unavailable" };
}

export default function ProfileEditor({
  cvImportEnabled = false,
}: {
  cvImportEnabled?: boolean;
}) {
  const [state, setState] = useState<EditorState>({ kind: "loading" });

  useEffect(() => {
    let isCurrent = true;
    void loadProfile().then((outcome) => {
      if (isCurrent) setState(toEditorState(outcome, Date.now()));
    });
    return () => {
      isCurrent = false;
    };
  }, []);

  async function reload() {
    setState({ kind: "loading" });
    setState(toEditorState(await loadProfile(), Date.now()));
  }

  if (state.kind === "loading") {
    return (
      <PageCard>
        <SkeletonRows rows={SKELETON_ROWS} label="Loading your profile" />
      </PageCard>
    );
  }

  if (state.kind === "unavailable") {
    return (
      <PageCard>
        <StateBlock
          mood="worried"
          title="We couldn't load your profile"
          actions={
            <Button type="button" onClick={() => void reload()}>
              Try again
            </Button>
          }
        >
          Your details are safe. Try again in a moment.
        </StateBlock>
      </PageCard>
    );
  }

  if (state.kind === "empty") {
    return (
      <PageCard>
        <StateBlock
          mood="happy"
          title="Let's set up your profile"
          actions={
            <Button
              type="button"
              onClick={() =>
                setState({ kind: "ready", profile: null, key: Date.now() })
              }
            >
              Set up my profile
            </Button>
          }
        >
          Fill in a short form once, and we&apos;ll find jobs that fit you.
        </StateBlock>
      </PageCard>
    );
  }

  return (
    <ProfileForm
      key={state.key}
      initial={state.profile}
      cvImportEnabled={cvImportEnabled}
      onReload={() => void reload()}
    />
  );
}
