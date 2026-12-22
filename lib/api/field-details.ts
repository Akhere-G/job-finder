import type { ZodError } from "zod";
import type { FieldDetail } from "./respond";

const BODY_FIELD = "body";
const UNRECOGNISED_MESSAGE = "Remove unrecognised fields.";

export function toFieldDetails(error: ZodError): FieldDetail[] {
  return error.issues.map((issue) => ({
    field: issue.path.join(".") || BODY_FIELD,
    message:
      issue.code === "unrecognized_keys" ? UNRECOGNISED_MESSAGE : issue.message,
  }));
}
