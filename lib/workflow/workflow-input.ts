import { z } from "zod";

export const runDateSchema = z.iso.date();
export const idSchema = z.guid();
