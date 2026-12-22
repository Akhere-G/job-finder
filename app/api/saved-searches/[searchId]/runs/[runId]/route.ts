import { creationRouteDeps } from "@/lib/searches/creation-route-deps";
import { createRunDetailHandler } from "@/lib/searches/run-routes";

export const GET = createRunDetailHandler(creationRouteDeps);
