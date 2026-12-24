import { createCvImportHandler } from "@/lib/cv/cv-import-route";
import { cvImportRouteDeps } from "@/lib/cv/cv-import-route-deps";

export const POST = createCvImportHandler(cvImportRouteDeps);
