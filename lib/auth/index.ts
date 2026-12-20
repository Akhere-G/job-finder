import "server-only";
import { after } from "next/server";
import { db } from "@/db/client";
import { config } from "@/lib/config";
import { emailSender } from "@/lib/email";
import { createAuth } from "./create-auth";

export const auth = createAuth({
  db,
  emailSender,
  settings: {
    secret: config.BETTER_AUTH_SECRET,
    baseURL: config.BETTER_AUTH_URL,
    googleClientId: config.GOOGLE_CLIENT_ID,
    googleClientSecret: config.GOOGLE_CLIENT_SECRET,
  },
  runInBackground: (task) => after(task),
});
