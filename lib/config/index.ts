import "server-only";
import { parseConfig } from "@/lib/config/parse-config";

export const config = parseConfig(process.env);
