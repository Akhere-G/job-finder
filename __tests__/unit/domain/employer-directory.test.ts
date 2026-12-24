import { describe, expect, it } from "vitest";
import {
  sortEmployersByName,
  toEmployerLastChecked,
} from "@/lib/domain/employer-directory";

const OLDER = new Date("2026-12-05T08:00:00.000Z");
const NEWER = new Date("2026-12-06T08:00:00.000Z");

describe("toEmployerLastChecked", () => {
  it.each([
    ["the oldest check when every board was checked", [NEWER, OLDER], OLDER],
    ["no time when any board was never checked", [NEWER, null], null],
    ["no time when there are no boards", [], null],
  ])("returns %s", (_, checks, expected) => {
    expect(toEmployerLastChecked(checks)).toEqual(expected);
  });
});

describe("sortEmployersByName", () => {
  it("orders by name ignoring case and accents, then by ID", () => {
    const rows = [
      { employerId: "b", name: "beta" },
      { employerId: "3", name: "Écho" },
      { employerId: "2", name: "alpha" },
      { employerId: "1", name: "Alpha" },
      { employerId: "4", name: "delta" },
    ];

    expect(
      sortEmployersByName(rows).map(({ employerId }) => employerId),
    ).toEqual(["1", "2", "b", "4", "3"]);
  });
});
