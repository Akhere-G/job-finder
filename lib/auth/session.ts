import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { db } from "@/db/client";
import { auth } from ".";
import { createSessionHelpers } from "./create-session-helpers";

export const { getUser, requireUser, requireApiUser } = createSessionHelpers({
  auth,
  db,
  getHeaders: headers,
  redirect,
  runInBackground: (task) => after(task),
  now: () => new Date(),
});
