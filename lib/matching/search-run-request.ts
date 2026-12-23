export const SEARCH_RUN_REQUEST_SCHEMA_VERSION = 1;

export type SearchRunRequest = {
  schemaVersion: typeof SEARCH_RUN_REQUEST_SCHEMA_VERSION;
  searchRunId: string;
};

export function searchRunRequest(searchRunId: string): SearchRunRequest {
  return { schemaVersion: SEARCH_RUN_REQUEST_SCHEMA_VERSION, searchRunId };
}
