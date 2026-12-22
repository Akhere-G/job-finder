import { createImportSavedJobsHandler } from "@/lib/applications/import-saved-jobs-route";
import { creationRouteDeps } from "@/lib/searches/creation-route-deps";

export const POST = createImportSavedJobsHandler(creationRouteDeps);
