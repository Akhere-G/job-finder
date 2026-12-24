import * as z from "zod";
import type { SwitchSave } from "@/components/ConfirmedSwitch";
import { IDEMPOTENCY_KEY_HEADER } from "@/lib/api/idempotency-key";
import { readApiFailure, requestJson } from "@/lib/api/request-json";
import type { FieldDetail } from "@/lib/api/respond";

const SAVED_SEARCHES_PATH = "/api/saved-searches";
const CRITERIA_VERSION_CONFLICT = "CRITERIA_VERSION_CONFLICT";
const INVALID_FIELD = "INVALID_FIELD";
const RATE_LIMITED = "RATE_LIMITED";
const ALERTS_FAILED_MESSAGE = "Email alerts could not be changed. Try again.";

const runResponseSchema = z.object({
  data: z.object({
    searchRun: z.object({ id: z.string(), status: z.string() }),
    dispatchStatus: z.enum(["sent", "pending"]),
  }),
});

const runStatusSchema = z.object({
  data: z.object({ status: z.string() }),
});

const updateResponseSchema = z.object({
  data: z.object({
    savedSearch: z.object({ criteriaVersion: z.number().optional() }),
    searchRun: z.object({ status: z.string() }).nullable(),
  }),
});

const alertsResponseSchema = z.object({
  data: z.object({ savedSearch: z.object({ alertsEnabled: z.boolean() }) }),
});

export type UpdateOutcome =
  | {
      kind: "saved";
      criteriaVersion: number | undefined;
      runStatus: string | null;
    }
  | { kind: "conflict" }
  | { kind: "rejected"; details: FieldDetail[] }
  | { kind: "unavailable" };

export type RunOutcome =
  | { kind: "queued"; runId: string; status: string; dispatched: boolean }
  | { kind: "limited" }
  | { kind: "unavailable" };

function searchPath(searchId: string) {
  return `${SAVED_SEARCHES_PATH}/${searchId}`;
}

export async function updateSavedSearch(
  searchId: string,
  body: unknown,
): Promise<UpdateOutcome> {
  const response = await requestJson(searchPath(searchId), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response) return { kind: "unavailable" };

  const updated = updateResponseSchema.safeParse(response.json);
  if (response.ok && updated.success) {
    const { savedSearch, searchRun } = updated.data.data;
    return {
      kind: "saved",
      criteriaVersion: savedSearch.criteriaVersion,
      runStatus: searchRun?.status ?? null,
    };
  }
  const failure = readApiFailure(response.json);
  if (failure?.code === CRITERIA_VERSION_CONFLICT) return { kind: "conflict" };
  if (failure?.code === INVALID_FIELD) {
    return { kind: "rejected", details: failure.details };
  }
  return { kind: "unavailable" };
}

export async function saveSearchAlerts(
  searchId: string,
  enabled: boolean,
): Promise<SwitchSave> {
  const response = await requestJson(searchPath(searchId), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ alertsEnabled: enabled }),
  });
  const saved = alertsResponseSchema.safeParse(response?.json);
  if (response?.ok && saved.success) {
    return {
      kind: "saved",
      checked: saved.data.data.savedSearch.alertsEnabled,
    };
  }
  return { kind: "failed", message: ALERTS_FAILED_MESSAGE };
}

export async function runSavedSearchNow(
  searchId: string,
  idempotencyKey: string,
): Promise<RunOutcome> {
  const response = await requestJson(`${searchPath(searchId)}/runs`, {
    method: "POST",
    headers: { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey },
  });
  if (!response) return { kind: "unavailable" };

  const ran = runResponseSchema.safeParse(response.json);
  if (response.ok && ran.success) {
    const { searchRun, dispatchStatus } = ran.data.data;
    return {
      kind: "queued",
      runId: searchRun.id,
      status: searchRun.status,
      dispatched: dispatchStatus === "sent",
    };
  }
  const failure = readApiFailure(response.json);
  return failure?.code === RATE_LIMITED
    ? { kind: "limited" }
    : { kind: "unavailable" };
}

export async function readRunStatus(
  searchId: string,
  runId: string,
): Promise<string | null> {
  const response = await requestJson(`${searchPath(searchId)}/runs/${runId}`);
  const read = runStatusSchema.safeParse(response?.json);
  return response?.ok && read.success ? read.data.data.status : null;
}

export async function deleteSavedSearch(searchId: string): Promise<boolean> {
  const response = await requestJson(searchPath(searchId), {
    method: "DELETE",
  });
  return response?.ok === true;
}
