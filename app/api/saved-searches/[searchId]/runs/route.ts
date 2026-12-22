import { runRouteDeps } from "@/lib/searches/run-route-deps";
import { createRunHandlers } from "@/lib/searches/run-routes";

export const { GET, POST } = createRunHandlers(runRouteDeps);
