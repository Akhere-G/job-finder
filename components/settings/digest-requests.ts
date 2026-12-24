import * as z from "zod";
import type { SwitchSave } from "@/components/ConfirmedSwitch";
import { readApiFailure, requestJson } from "@/lib/api/request-json";

const SETTINGS_PATH = "/api/settings";
const EMAIL_NOT_VERIFIED = "EMAIL_NOT_VERIFIED";
export const NOT_VERIFIED_MESSAGE =
  "Verify your email address before turning on email digests.";
const FAILED_MESSAGE = "Email digests could not be changed. Try again.";

const settingsResponseSchema = z.object({
  data: z.object({
    settings: z.object({ emailDigestsEnabled: z.boolean() }),
  }),
});

export async function saveEmailDigests(enabled: boolean): Promise<SwitchSave> {
  const response = await requestJson(SETTINGS_PATH, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ emailDigestsEnabled: enabled }),
  });
  if (!response) return { kind: "failed", message: FAILED_MESSAGE };

  const saved = settingsResponseSchema.safeParse(response.json);
  if (response.ok && saved.success) {
    return {
      kind: "saved",
      checked: saved.data.data.settings.emailDigestsEnabled,
    };
  }
  const failure = readApiFailure(response.json);
  const message =
    failure?.code === EMAIL_NOT_VERIFIED
      ? NOT_VERIFIED_MESSAGE
      : FAILED_MESSAGE;
  return { kind: "failed", message };
}
