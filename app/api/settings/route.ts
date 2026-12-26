import { createSettingsHandlers } from "@/lib/accounts/settings-route";
import { appRouteDeps } from "@/lib/auth/app-route-deps";

export const { GET, PATCH } = createSettingsHandlers(appRouteDeps);
