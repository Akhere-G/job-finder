import { db } from "@/db/client";
import type * as z from "zod";
import type { StoredProfileDetails } from "@/lib/accounts/read-profile-details";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import {
  DEFAULT_RESULT_VIEW,
  resultViewSchema,
} from "@/lib/search/result-view";
import {
  searchActionResultSchema,
  type SearchActionResult,
  type SearchError,
} from "@/lib/search/response";
import {
  runSearch,
  SearchDatabaseUnavailableError,
} from "@/lib/search/search-service";

const ERROR_MESSAGES = {
  INVALID_FIELD: "Check the search criteria.",
  DATABASE_UNAVAILABLE: "Search is temporarily unavailable. Try again later.",
  INTERNAL_ERROR: "Search could not be completed. Try again later.",
} satisfies Record<SearchError["code"], string>;

function searchFailure(
  requestId: string,
  code: SearchError["code"],
  details?: SearchError["details"],
): SearchActionResult {
  return {
    ok: false,
    requestId,
    error: { code, message: ERROR_MESSAGES[code], ...(details && { details }) },
  };
}

function fieldDetails(issues: readonly z.core.$ZodIssue[], prefix?: string) {
  return issues.map((issue) => {
    const path = prefix ? [prefix, ...issue.path] : issue.path;
    return {
      field: path.join(".") || "body",
      message:
        issue.code === "unrecognized_keys"
          ? "Remove unrecognised fields."
          : issue.message,
    };
  });
}

export async function searchJobsAction(
  input: unknown,
  viewInput: unknown = DEFAULT_RESULT_VIEW,
  profile: StoredProfileDetails | null = null,
): Promise<SearchActionResult> {
  const requestId = crypto.randomUUID();
  const criteria = searchCriteriaSchema.safeParse(input);
  if (!criteria.success) {
    return searchFailure(
      requestId,
      "INVALID_FIELD",
      fieldDetails(criteria.error.issues),
    );
  }
  const view = resultViewSchema.safeParse(viewInput);
  if (!view.success) {
    return searchFailure(
      requestId,
      "INVALID_FIELD",
      fieldDetails(view.error.issues, "view"),
    );
  }

  try {
    const { data, meta } = await runSearch(db, criteria.data, view.data, {
      now: () => new Date(),
      profile,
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
