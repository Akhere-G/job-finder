import { createNotificationsHandlers } from "@/lib/notifications/notifications-routes";
import { creationRouteDeps } from "@/lib/searches/creation-route-deps";

export const { PATCH } = createNotificationsHandlers(creationRouteDeps);
