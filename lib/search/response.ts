import { providerEnum, salaryPeriodEnum } from "@/db/enums";
import * as z from "zod";
import { SEARCH_MAX_PAGES } from "@/lib/config/parse-config";
import { MAX_LIMIT } from "./criteria";
import { SEARCH_SORTS } from "./result-view";
import { MAX_REASONS } from "./job-ranker";
import { MATCH_VERDICTS } from "@/lib/domain/daily-match-limits";

const salarySchema = z
  .strictObject({
    min: z.number().int().positive(),
    max: z.number().int().positive(),
    currency: z.string().regex(/^[A-Z]{3}$/),
    period: z.enum(salaryPeriodEnum.enumValues),
  })
  .refine(({ min, max }) => min <= max);

const timestamp = z.iso.datetime();

const matchSchema = z.strictObject({
  verdict: z.enum(MATCH_VERDICTS),
  badges: z.array(
    z.strictObject({
      label: z.string(),
      tone: z.enum(["sage", "red", "grey"]),
    }),
  ),
  reasons: z.array(z.string()),
  watchOut: z.array(z.string()),
});

const searchJobSchema = z.strictObject({
  jobId: z.uuid(),
  title: z.string(),
  company: z.strictObject({ id: z.uuid(), name: z.string() }),
  location: z.string().nullable(),
  workMode: z.enum(["remote", "hybrid", "in-office", "unspecified"]),
  salary: salarySchema.nullable(),
  fitSummary: z.string(),
  reasons: z.array(z.string()).max(MAX_REASONS),
  missingInformation: z.array(z.string()),
  applyUrl: z.url({ protocol: /^https$/ }),
  source: z.enum(providerEnum.enumValues),
  postedAt: timestamp.nullable(),
  firstSeenAt: timestamp,
  lastCheckedAt: timestamp,
  collapsedCount: z.number().int().nonnegative(),
  match: matchSchema.nullable(),
  distanceMiles: z.number().nonnegative().nullable(),
});

const count = z.number().int().nonnegative();
const requestId = z.string().min(1);

export const searchResponseSchema = z.strictObject({
  data: z.strictObject({
    results: z.array(searchJobSchema).max(MAX_LIMIT),
  }),
  meta: z.strictObject({
    resultCount: count,
    totalCount: count,
    page: z.number().int().min(1).max(SEARCH_MAX_PAGES),
    pageCount: z.number().int().min(1).max(SEARCH_MAX_PAGES),
    sort: z.enum(SEARCH_SORTS),
    hiddenCount: count,
    tooFarCount: count,
    avoidedSectorCount: count,
    personalised: z.boolean(),
    boardsChecked: count,
    employerCount: count,
    partialCoverage: z.boolean(),
    oldestCheckAt: timestamp.nullable(),
    requestId,
  }),
});

const searchErrorSchema = z.strictObject({
  code: z.enum(["INVALID_FIELD", "DATABASE_UNAVAILABLE", "INTERNAL_ERROR"]),
  message: z.string(),
  details: z
    .array(z.strictObject({ field: z.string(), message: z.string() }))
    .optional(),
});

export const searchActionResultSchema = z.discriminatedUnion("ok", [
  searchResponseSchema.extend({ ok: z.literal(true) }),
  z.strictObject({ ok: z.literal(false), requestId, error: searchErrorSchema }),
]);

export type SearchJob = z.infer<typeof searchJobSchema>;
export type SearchMatch = z.infer<typeof matchSchema>;
export type SearchResponse = z.infer<typeof searchResponseSchema>;
export type SearchError = z.infer<typeof searchErrorSchema>;
export type SearchActionResult = z.infer<typeof searchActionResultSchema>;
