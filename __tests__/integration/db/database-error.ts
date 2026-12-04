import { DrizzleQueryError } from "drizzle-orm";
import { DatabaseError } from "pg";

export const UNIQUE_VIOLATION = "23505";
export const FOREIGN_KEY_VIOLATION = "23503";
export const CHECK_VIOLATION = "23514";

export async function captureDatabaseError(
  operation: PromiseLike<unknown>,
): Promise<DatabaseError> {
  const rejection = await operation.then(
    () => undefined,
    (error: unknown) => error,
  );
  if (!(rejection instanceof DrizzleQueryError)) {
    throw new Error("Expected the operation to fail with a DrizzleQueryError.");
  }
  if (!(rejection.cause instanceof DatabaseError)) {
    throw new Error("Expected the query error to wrap a pg DatabaseError.");
  }
  return rejection.cause;
}
