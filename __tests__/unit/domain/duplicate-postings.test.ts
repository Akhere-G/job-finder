import { describe, expect, it } from "vitest";
import {
  collapseDuplicatePostings,
  postingKey,
  type PostingIdentity,
} from "@/lib/domain/duplicate-postings";

const OLDER = new Date("2026-12-01T09:00:00.000Z");
const NEWER = new Date("2026-12-02T09:00:00.000Z");

function posting(overrides: Partial<PostingIdentity> = {}): PostingIdentity {
  return {
    id: "10000000-0000-4000-8000-000000000001",
    employerId: "20000000-0000-4000-8000-000000000001",
    title: "Senior Software Engineer",
    locationText: "London, UK",
    firstSeenAt: OLDER,
    ...overrides,
  };
}

describe("postingKey", () => {
  it.each([
    ["case and spacing", { title: "  senior   SOFTWARE engineer " }, true],
    [
      "compatibility characters",
      { title: "\uFF33enior Software Engineer" },
      true,
    ],
    ["location spacing", { locationText: "london,  uk" }, true],
    [
      "another employer",
      { employerId: "20000000-0000-4000-8000-000000000002" },
      false,
    ],
    ["another title", { title: "Staff Software Engineer" }, false],
    ["another location", { locationText: "Manchester, UK" }, false],
    ["no location", { locationText: null }, false],
  ])("treats a posting differing by %s as same=%s", (_, overrides, same) => {
    expect(postingKey(posting(overrides)) === postingKey(posting())).toBe(same);
  });

  it("treats a missing location as an empty one", () => {
    expect(postingKey(posting({ locationText: null }))).toBe(
      postingKey(posting({ locationText: "  " })),
    );
  });
});

describe("collapseDuplicatePostings", () => {
  it("keeps the newest posting of each group, counts the others and keeps input order", () => {
    const older = posting({ id: "10000000-0000-4000-8000-00000000000a" });
    const newer = posting({
      id: "10000000-0000-4000-8000-00000000000b",
      firstSeenAt: NEWER,
    });
    const tieLow = posting({
      id: "10000000-0000-4000-8000-000000000003",
      title: "Data Engineer",
    });
    const tieHigh = posting({
      id: "10000000-0000-4000-8000-000000000004",
      title: "Data Engineer",
    });
    const single = posting({
      id: "10000000-0000-4000-8000-000000000005",
      title: "Designer",
    });

    expect(
      collapseDuplicatePostings([single, tieHigh, older, tieLow, newer]),
    ).toEqual([
      { job: single, collapsedCount: 0 },
      { job: tieLow, collapsedCount: 1 },
      { job: newer, collapsedCount: 1 },
    ]);
  });
});
