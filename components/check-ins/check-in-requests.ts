import * as z from "zod";
import { requestJson } from "@/lib/api/request-json";
import type { CheckInAnswer } from "@/lib/domain/check-ins";

const CHECK_INS_PATH = "/api/check-ins";

const checkInSchema = z.object({
  jobId: z.uuid(),
  title: z.string(),
  company: z.object({ id: z.uuid(), name: z.string() }),
  status: z.enum(["applied", "interviewing"]),
  statusChangedAt: z.iso.datetime(),
});

const checkInsResponseSchema = z.object({
  data: z.object({ checkIns: z.array(checkInSchema) }),
});

export type CheckIn = z.output<typeof checkInSchema>;

export async function loadCheckIns(): Promise<CheckIn[]> {
  const response = await requestJson(CHECK_INS_PATH);
  if (!response?.ok) return [];
  const parsed = checkInsResponseSchema.safeParse(response.json);
  return parsed.success ? parsed.data.data.checkIns : [];
}

function postJson(path: string, body?: object) {
  return requestJson(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
}

export async function answerCheckIn(
  jobId: string,
  answer: CheckInAnswer,
): Promise<boolean> {
  const response = await postJson(`${CHECK_INS_PATH}/answers`, {
    jobId,
    answer,
  });
  return response?.ok === true;
}

export async function snoozeCheckIns(): Promise<boolean> {
  const response = await postJson(`${CHECK_INS_PATH}/snooze`);
  return response?.ok === true;
}
