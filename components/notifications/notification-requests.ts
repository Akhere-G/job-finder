import * as z from "zod";
import { requestJson } from "@/lib/api/request-json";

const NOTIFICATIONS_PATH = "/api/notifications";

const notificationSchema = z.object({
  id: z.string(),
  digestDate: z.string(),
  jobCount: z.int().nonnegative(),
  readAt: z.string().nullable(),
});

const listSchema = z.object({
  data: z.object({ notifications: z.array(notificationSchema) }),
});

export type MenuNotification = z.infer<typeof notificationSchema>;

export async function loadNotifications(): Promise<MenuNotification[] | null> {
  const response = await requestJson(NOTIFICATIONS_PATH, { method: "GET" });
  if (!response?.ok) return null;
  const parsed = listSchema.safeParse(response.json);
  return parsed.success ? parsed.data.data.notifications : null;
}

export async function markNotificationRead(id: string): Promise<boolean> {
  const response = await requestJson(`${NOTIFICATIONS_PATH}/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ read: true }),
  });
  return response?.ok ?? false;
}
