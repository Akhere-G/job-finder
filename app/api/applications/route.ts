import { createApplicationsListHandler } from "@/lib/applications/applications-routes";
import { creationRouteDeps } from "@/lib/searches/creation-route-deps";

export const GET = createApplicationsListHandler(creationRouteDeps);
