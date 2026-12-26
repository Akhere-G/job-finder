import type { NextConfig } from "next";

const REMOVED_PAGE_REDIRECTS = [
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
];

const nextConfig: NextConfig = {
  async redirects() {
    return REMOVED_PAGE_REDIRECTS;
  },
  logging: {
    incomingRequests: {
      ignore: [
        /^\/(?:search|jobs)\?/,
        /^\/api\/auth\//,
        /^\/reset-password(?:\?|$)/,
      ],
    },
  },
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  deploymentId: process.env.DEPLOYMENT_VERSION,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  output: "standalone",
};

export default nextConfig;
