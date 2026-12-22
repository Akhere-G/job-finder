import { creationRouteDeps } from "@/lib/searches/creation-route-deps";
import { createSavedSearchHandler } from "@/lib/searches/create-saved-search-route";
import { createListSavedSearchesHandler } from "@/lib/searches/saved-search-routes";

export const GET = createListSavedSearchesHandler(creationRouteDeps);
export const POST = createSavedSearchHandler(creationRouteDeps);
