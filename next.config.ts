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

const REPORT_ONLY_CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "font-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://accounts.google.com",
  "object-src 'none'",
].join("; ");

const SECURITY_HEADERS = [
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
  {
    key: "Content-Security-Policy-Report-Only",
    value: REPORT_ONLY_CONTENT_SECURITY_POLICY,
  },
];

const nextConfig: NextConfig = {
  async redirects() {
    return REMOVED_PAGE_REDIRECTS;
  },
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  poweredByHeader: false,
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
