import "server-only";
import type { CvImportOptions } from "@/components/cv/CvImport";
import { config } from "@/lib/config";

export function cvImportOptions(
  signedIn: boolean,
): CvImportOptions | undefined {
  return config.CV_IMPORT_ENABLED ? { signedIn } : undefined;
}
