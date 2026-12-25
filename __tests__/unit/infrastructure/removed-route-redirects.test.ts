import { describe, expect, it } from "vitest";
import nextConfig from "@/next.config";

describe("redirects for removed pages", () => {
  it("sends Signals and saved searches to Jobs and Saved to Applications", async () => {
    const redirects = await nextConfig.redirects?.();

    expect(redirects).toEqual([
      { source: "/signals", destination: "/jobs", permanent: true },
      { source: "/searches", destination: "/jobs", permanent: true },
      { source: "/searches/:path*", destination: "/jobs", permanent: true },
      {
        source: "/saved",
        destination: "/applications?status=saved",
        permanent: true,
      },
    ]);
  });
});
