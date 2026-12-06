import { describe, expect, it } from "vitest";
import { toApiWorkMode, toDatabaseWorkMode } from "@/lib/domain/work-mode";

describe("work mode mapping", () => {
  it("maps in-office to in_office and back", () => {
    expect(toDatabaseWorkMode("in-office")).toBe("in_office");
    expect(toApiWorkMode("in_office")).toBe("in-office");
  });

  it("leaves other modes unchanged", () => {
    expect(toDatabaseWorkMode("remote")).toBe("remote");
    expect(toApiWorkMode("hybrid")).toBe("hybrid");
  });
});
