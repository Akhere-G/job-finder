import { NextResponse, type NextRequest } from "next/server";
import { checkSearchRateLimit } from "@/lib/rate-limit";
import type { SearchCriteria } from "@/lib/search/criteria";
import {
  parseSearchValues,
  readSearchValues,
  searchHref,
} from "@/lib/search/search-query";

const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 60 * SECONDS_PER_MINUTE;
const durationList = new Intl.ListFormat("en-GB");

function retryWait(seconds: number) {
  const units = [
    [Math.floor(seconds / SECONDS_PER_HOUR), "hour"],
    [Math.floor((seconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE), "minute"],
    [seconds % SECONDS_PER_MINUTE, "second"],
  ] as const;

  return durationList.format(
    units
      .filter(([value]) => value > 0)
      .map(([value, unit]) => `${value} ${unit}${value === 1 ? "" : "s"}`),
  );
}

function blockedSearchResponse(
  criteria: SearchCriteria,
  retryAfterSeconds?: number,
) {
  const headers = new Headers({
    "Cache-Control": "no-store",
    "Content-Type": "text/html; charset=utf-8",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex, nofollow",
  });
  const limited = retryAfterSeconds !== undefined;
  if (limited) headers.set("Retry-After", String(retryAfterSeconds));

  const message = limited
    ? `You’ve reached the search limit. Try again in ${retryWait(retryAfterSeconds)}.`
    : "We couldn’t verify this search request. Try again later.";
  const editHref = searchHref("/search", criteria).replaceAll("&", "&amp;");

  return new NextResponse(
    `<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Search results | BuzzScout</title>
  <style>
    body { margin: 0; background: #faf6eb; color: #211b12; font: 1rem/1.5 system-ui, sans-serif; }
    main { max-inline-size: 76rem; margin-inline: auto; padding: 1.5rem 1rem; }
    h1 { margin: 0 0 1.5rem; padding-block-end: 1rem; border-block-end: 1px solid #d9cfbb; font-size: 1.75rem; font-weight: 800; letter-spacing: -0.03em; }
    p { margin: 0 0 1rem; padding: 0.75rem 1rem; border: 1px solid #d9cfbb; border-inline-start: 5px solid #922821; border-radius: 0.5rem; background: #f8e3e0; }
    nav { display: flex; flex-wrap: wrap; gap: 0.25rem 1.25rem; }
    a { display: inline-flex; align-items: center; min-block-size: 2.75rem; color: inherit; text-underline-offset: 0.2em; }
    a:focus-visible { outline: 3px solid #28583d; outline-offset: 2px; }
  </style>
</head>
<body>
  <main>
    <h1>Search results</h1>
    <p role="status">${message}</p>
    <nav aria-label="Search results">
      <a href="${editHref}">Edit search</a>
      <a href="/saved">Saved jobs</a>
    </nav>
  </main>
</body>
</html>`,
    { headers, status: limited ? 429 : 400 },
  );
}

export async function proxy(request: NextRequest) {
  const criteria = parseSearchValues(
    readSearchValues(request.nextUrl.searchParams),
  );
  if (!criteria.success) return NextResponse.next();

  const decision = await checkSearchRateLimit(
    request.headers.get("x-forwarded-for"),
  );
  if (decision.status === "allowed") return NextResponse.next();

  return blockedSearchResponse(
    criteria.data,
    decision.status === "limited" ? decision.retryAfterSeconds : undefined,
  );
}

export const config = { matcher: ["/jobs", "/jobs/:jobId"] };
