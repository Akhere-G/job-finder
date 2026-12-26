import * as z from "zod";

export function isUuid(value: string): boolean {
  return z.guid().safeParse(value).success;
}
