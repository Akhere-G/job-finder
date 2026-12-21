import "server-only";
import { redirect } from "next/navigation";
import { db } from "@/db/client";
import { hasProfile } from "./has-profile";

const ONBOARDING_PATH = "/onboarding";

export async function requireProfile(userId: string): Promise<void> {
  if (await hasProfile(db, userId)) return;
  redirect(ONBOARDING_PATH);
}
