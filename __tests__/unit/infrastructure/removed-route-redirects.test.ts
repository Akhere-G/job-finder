import { describe, expect, it } from "vitest";
import nextConfig from "@/next.config";

describe("redirects for removed pages", () => {
  it("sends Signals and saved searches to Jobs, Saved to Applications, onboarding to profile setup and Notifications to Jobs", async () => {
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
      { source: "/onboarding", destination: "/profile/setup", permanent: true },
      {
        source: "/onboarding/:path*",
        destination: "/profile/setup",
        permanent: true,
      },
      { source: "/notifications", destination: "/jobs", permanent: true },
    ]);
  });
});
