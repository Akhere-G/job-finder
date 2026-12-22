import { creationRouteDeps } from "@/lib/searches/creation-route-deps";
import { createSavedSearchHandlers } from "@/lib/searches/saved-search-routes";

export const { GET, PATCH, DELETE } =
  createSavedSearchHandlers(creationRouteDeps);
