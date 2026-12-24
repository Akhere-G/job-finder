import { createSettingsHandlers } from "@/lib/accounts/settings-route";
import { creationRouteDeps } from "@/lib/searches/creation-route-deps";

export const { GET, PATCH } = createSettingsHandlers(creationRouteDeps);
