import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { relations } from "./schema";
import { config } from "@/lib/config";

export const db = drizzle(config.DATABASE_URL, { relations });
