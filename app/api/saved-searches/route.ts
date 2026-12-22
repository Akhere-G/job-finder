import { creationRouteDeps } from "@/lib/searches/creation-route-deps";
import { createSavedSearchHandler } from "@/lib/searches/create-saved-search-route";

export const POST = createSavedSearchHandler(creationRouteDeps);
