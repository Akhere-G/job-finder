import { createNotificationsHandlers } from "@/lib/notifications/notifications-routes";
import { appRouteDeps } from "@/lib/auth/app-route-deps";

export const { PATCH } = createNotificationsHandlers(appRouteDeps);
