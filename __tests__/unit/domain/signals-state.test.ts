import { describe, expect, it } from "vitest";
import { signalsPageState } from "@/lib/domain/signals-state";

type Status = "pending" | "running" | "complete" | "failed" | "superseded";

function search(newestRunStatus: Status | null, isNew: boolean[] = []) {
  const matches = [];
  for (const value of isNew) matches.push({ isNew: value });
  return { newestRunStatus, matches };
}

describe("signalsPageState", () => {
  it("reports a failed run when nothing is new and a search's newest run failed", () => {
    expect(signalsPageState([search("complete"), search("failed")])).toEqual({
      kind: "run_failed",
    });
    expect(signalsPageState([search("failed", [false])])).toEqual({
      kind: "run_failed",
    });
  });

  it("still shows new matches when a run failed", () => {
    expect(signalsPageState([search("failed", [true, false])])).toEqual({
      kind: "new_matches",
      newCount: 1,
    });
  });

  it("keeps the other states when no run failed", () => {
    expect(signalsPageState([])).toEqual({ kind: "no_searches" });
    expect(signalsPageState([search("complete")])).toEqual({
      kind: "no_matches",
    });
    expect(signalsPageState([search("complete", [false])])).toEqual({
      kind: "caught_up",
    });
  });
});
