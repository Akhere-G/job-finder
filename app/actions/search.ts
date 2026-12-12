"use server";

import { db } from "@/db/client";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import {
  searchActionResultSchema,
  type SearchActionResult,
  type SearchError,
} from "@/lib/search/response";
import {
  runSearch,
  SearchDatabaseUnavailableError,
} from "@/lib/search/search-service";

const MAX_CRITERIA_BYTES = 8_192;

const ERROR_MESSAGES = {
  BODY_TOO_LARGE: "The search criteria exceed 8 KB.",
  INVALID_FIELD: "Check the search criteria.",
  DATABASE_UNAVAILABLE: "Search is temporarily unavailable. Try again later.",
  INTERNAL_ERROR: "Search could not be completed. Try again later.",
} satisfies Record<SearchError["code"], string>;

function searchFailure(
  requestId: string,
  code: SearchError["code"],
  details?: SearchError["details"],
): SearchActionResult {
  return searchActionResultSchema.parse({
    ok: false,
    requestId,
    error: { code, message: ERROR_MESSAGES[code], ...(details && { details }) },
  });
}

export async function searchJobsAction(
  input: unknown,
): Promise<SearchActionResult> {
  const requestId = crypto.randomUUID();
  let copy: unknown;
  let json: string | undefined;
  try {
    copy = structuredClone(input);
    json = JSON.stringify(copy);
  } catch {
    return searchFailure(requestId, "INVALID_FIELD");
  }

  if (json === undefined) return searchFailure(requestId, "INVALID_FIELD");
  if (Buffer.byteLength(json, "utf8") > MAX_CRITERIA_BYTES) {
    return searchFailure(requestId, "BODY_TOO_LARGE");
  }

  const criteria = searchCriteriaSchema.safeParse(copy);
  if (!criteria.success) {
    const details = criteria.error.issues.map((issue) => ({
      field: issue.path.join(".") || "body",
      message:
        issue.code === "unrecognized_keys"
          ? "Remove unrecognised fields."
          : issue.message,
    }));
    return searchFailure(requestId, "INVALID_FIELD", details);
  }

  try {
    const { data, meta } = await runSearch(db, criteria.data, {
      now: () => new Date(),
    });
    return searchActionResultSchema.parse({
      ok: true,
      data,
      meta: { ...meta, requestId },
    });
  } catch (error) {
    if (error instanceof SearchDatabaseUnavailableError) {
      return searchFailure(requestId, "DATABASE_UNAVAILABLE");
    }
    console.error(JSON.stringify({ requestId, code: "INTERNAL_ERROR" }));
    return searchFailure(requestId, "INTERNAL_ERROR");
  }
}
