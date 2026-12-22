import type * as z from "zod";
import { parseIdempotencyKey } from "./idempotency-key";
import {
  authenticateMutation,
  readValidatedBody,
  reject,
  type MutationAccess,
  type MutationCaller,
  type MutationOptions,
  type Rejection,
} from "./read-mutation";
import { errorResponse } from "./respond";

export type IdempotentCaller = MutationCaller & { idempotencyKey: string };

export type IdempotentMutation<Body> = IdempotentCaller & { body: Body };

export async function authenticateIdempotentMutation(
  request: Request,
  access: MutationAccess,
): Promise<{ ok: true; caller: IdempotentCaller } | Rejection> {
  const authenticated = await authenticateMutation(request, access);
  if (!authenticated.ok) return authenticated;

  const { caller } = authenticated;
  const key = parseIdempotencyKey(request.headers);
  if (!key.ok) {
    return reject(
      errorResponse("INVALID_FIELD", caller.requestId, key.details),
    );
  }
  return { ok: true, caller: { ...caller, idempotencyKey: key.key } };
}

export async function readIdempotentMutation<Schema extends z.ZodType>(
  request: Request,
  { schema, ...access }: MutationOptions<Schema>,
): Promise<
  { ok: true; mutation: IdempotentMutation<z.output<Schema>> } | Rejection
> {
  const authenticated = await authenticateIdempotentMutation(request, access);
  if (!authenticated.ok) return authenticated;

  const { caller } = authenticated;
  const read = await readValidatedBody(request, schema, caller.requestId);
  if (!read.ok) return read;
  return { ok: true, mutation: { ...caller, body: read.body } };
}
