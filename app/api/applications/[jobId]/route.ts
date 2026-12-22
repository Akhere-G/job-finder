import { createApplicationHandlers } from "@/lib/applications/applications-routes";
import { creationRouteDeps } from "@/lib/searches/creation-route-deps";

export const { PUT, DELETE } = createApplicationHandlers(creationRouteDeps);
