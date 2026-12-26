import { createApplicationHandlers } from "@/lib/applications/applications-routes";
import { appRouteDeps } from "@/lib/auth/app-route-deps";

export const { PUT, DELETE } = createApplicationHandlers(appRouteDeps);
