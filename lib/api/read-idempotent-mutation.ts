import type * as z from "zod";
import { parseIdempotencyKey } from "./idempotency-key";
import {
  authenticateMutation,
  readValidatedBody,
  reject,
  type MutationCaller,
  type MutationOptions,
  type Rejection,
} from "./read-mutation";
import { errorResponse } from "./respond";

export type IdempotentMutation<Body> = MutationCaller & {
  idempotencyKey: string;
  body: Body;
};

export async function readIdempotentMutation<Schema extends z.ZodType>(
  request: Request,
  { schema, ...access }: MutationOptions<Schema>,
): Promise<
  { ok: true; mutation: IdempotentMutation<z.output<Schema>> } | Rejection
> {
  const authenticated = await authenticateMutation(request, access);
  if (!authenticated.ok) return authenticated;

  const { caller } = authenticated;
  const key = parseIdempotencyKey(request.headers);
  if (!key.ok) {
    return reject(
      errorResponse("INVALID_FIELD", caller.requestId, key.details),
    );
  }

  const read = await readValidatedBody(request, schema, caller.requestId);
  if (!read.ok) return read;
  return {
    ok: true,
    mutation: { ...caller, idempotencyKey: key.key, body: read.body },
  };
}
