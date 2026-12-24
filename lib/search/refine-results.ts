import { flattenError } from "zod";
import type { SearchCriteria } from "./criteria";
import {
  DEFAULT_RESULT_VIEW,
  type ResultView,
  resultsHref,
} from "./result-view";
import { parseSearchValues, readSearchValues } from "./search-query";

export type RefineTarget =
  | { success: true; href: string }
  | { success: false; errors: Record<string, string> };

export function refineFields(
  criteria: SearchCriteria,
  view: ResultView,
): [string, string][] {
  const fields: [string, string][] = [];
  const anyRoleYears = criteria.roles.some(
    (role) => role.yearsExperience !== undefined,
  );
  for (const role of criteria.roles) {
    fields.push(["roles", role.title]);
    if (anyRoleYears) {
      fields.push(["roleYears", String(role.yearsExperience ?? "")]);
    }
  }
  for (const skill of criteria.skills ?? []) fields.push(["skills", skill]);
  if (view.sort !== DEFAULT_RESULT_VIEW.sort) fields.push(["sort", view.sort]);
  return fields;
}

export function refineTarget(
  params: URLSearchParams,
  view: ResultView,
): RefineTarget {
  const result = parseSearchValues(readSearchValues(params));
  if (result.success) {
    return {
      success: true,
      href: resultsHref(result.data, { sort: view.sort, page: 1 }),
    };
  }

  const { fieldErrors } = flattenError(result.error);
  return {
    success: false,
    errors: Object.fromEntries(
      Object.entries(fieldErrors).map(([name, messages]) => [
        name,
        [...new Set(messages)].join(" "),
      ]),
    ),
  };
}
