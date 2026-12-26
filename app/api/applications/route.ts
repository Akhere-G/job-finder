import { createApplicationsListHandler } from "@/lib/applications/applications-routes";
import { appRouteDeps } from "@/lib/auth/app-route-deps";

export const GET = createApplicationsListHandler(appRouteDeps);
