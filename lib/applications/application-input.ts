import * as z from "zod";
import {
  APPLICATION_STATUSES,
  REVIEW_STATES,
} from "@/lib/domain/application-transitions";

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

export const applicationChangeSchema = z.strictObject({
  status: z.enum(APPLICATION_STATUSES).nullable().optional(),
  reviewState: z.enum(REVIEW_STATES).optional(),
});

export type ApplicationChangeInput = z.output<typeof applicationChangeSchema>;

export type ApplicationCursor = { updatedAt: Date; id: string };

const cursorPayloadSchema = z.strictObject({
  updatedAt: z.iso.datetime(),
  id: z.guid(),
});

export function encodeApplicationCursor({
  updatedAt,
  id,
}: ApplicationCursor): string {
  const payload = { updatedAt: updatedAt.toISOString(), id };
  return Buffer.from(JSON.stringify(payload)).toString("base64url");
}

function decodeApplicationCursor(value: string): ApplicationCursor | undefined {
  try {
    const payload = cursorPayloadSchema.safeParse(
      JSON.parse(Buffer.from(value, "base64url").toString("utf8")),
    );
    if (!payload.success) return;
    return {
      updatedAt: new Date(payload.data.updatedAt),
      id: payload.data.id,
    };
  } catch {
    return;
  }
}

const cursorSchema = z.string().transform((value, context) => {
  const cursor = decodeApplicationCursor(value);
  if (!cursor) {
    context.addIssue({
      code: "custom",
      message: "Use the cursor from the previous page.",
    });
    return z.NEVER;
  }
  return cursor;
});

export const listApplicationsQuerySchema = z.object({
  status: z.enum(APPLICATION_STATUSES).optional(),
  tracked: z
    .literal("true")
    .transform(() => true)
    .optional(),
  reviewState: z.enum(REVIEW_STATES).optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .default(DEFAULT_PAGE_SIZE),
  cursor: cursorSchema.optional(),
});

export type ListApplicationsQuery = z.output<
  typeof listApplicationsQuerySchema
>;

export const MAX_IMPORT_JOB_IDS = 200;

export const importSavedJobsSchema = z.strictObject({
  jobIds: z.array(z.string()).max(MAX_IMPORT_JOB_IDS),
});
