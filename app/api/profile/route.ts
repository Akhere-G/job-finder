import { createProfileHandlers } from "@/lib/accounts/profile-route";
import { profileRouteDeps } from "@/lib/accounts/profile-route-deps";

export const { GET, PUT } = createProfileHandlers(profileRouteDeps);
