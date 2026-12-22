import { afterEach, describe, expect, it, vi } from "vitest";
import { logProductEvent } from "@/lib/metrics/product-events";

const USER_ID = "10000000-0000-4000-8000-000000000001";

afterEach(() => vi.restoreAllMocks());

describe("product event log line", () => {
  it("is one JSON line holding the event name and the user ID only", () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});

    logProductEvent("search_saved", USER_ID);

    expect(info).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(info.mock.calls[0][0]))).toEqual({
      event: "search_saved",
      userId: USER_ID,
    });
  });
});
