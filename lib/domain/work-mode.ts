export type ApiWorkMode = "remote" | "hybrid" | "in-office" | "unspecified";
export type DatabaseWorkMode =
  "remote" | "hybrid" | "in_office" | "unspecified";

export function toDatabaseWorkMode(mode: ApiWorkMode): DatabaseWorkMode {
  return mode === "in-office" ? "in_office" : mode;
}

export function toApiWorkMode(mode: DatabaseWorkMode): ApiWorkMode {
  return mode === "in_office" ? "in-office" : mode;
}
