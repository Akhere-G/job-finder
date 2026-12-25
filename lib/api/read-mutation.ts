import { randomUUID } from "node:crypto";
import type * as z from "zod";
import { databaseUnavailableResponse } from "./database-unavailable";
import { toFieldDetails } from "./field-details";
import { readJsonBody } from "./read-json-body";
import { errorResponse } from "./respond";

export type Authenticate = (
  requestId: string,
) => Promise<{ id: string } | Response>;

export type Rejection = { ok: false; response: Response };

export type MutationCaller = { requestId: string; userId: string };

export type MutationAccess = {
  trustedOrigin: string;
  authenticate: Authenticate;
};

export type MutationOptions<Schema extends z.ZodType> = MutationAccess & {
  schema: Schema;
  maxBodyBytes?: number;
};

export function reject(response: Response): Rejection {
  return { ok: false, response };
}

export async function authenticateRequest(
  authenticate: Authenticate,
  requestId: string,
): Promise<{ id: string } | Response> {
  try {
    return await authenticate(requestId);
  } catch (error) {
    return databaseUnavailableResponse(error, requestId);
  }
}

export async function authenticateMutation(
  request: Request,
  { trustedOrigin, authenticate }: MutationAccess,
): Promise<{ ok: true; caller: MutationCaller } | Rejection> {
  const requestId = randomUUID();
  if (request.headers.get("origin") !== trustedOrigin) {
    return reject(errorResponse("INVALID_ORIGIN", requestId));
  }

  const user = await authenticateRequest(authenticate, requestId);
  if (user instanceof Response) return reject(user);
  return { ok: true, caller: { requestId, userId: user.id } };
}

export async function readValidatedBody<Schema extends z.ZodType>(
  request: Request,
  schema: Schema,
  requestId: string,
  maxBodyBytes?: number,
): Promise<{ ok: true; body: z.output<Schema> } | Rejection> {
  const json = await readJsonBody(request, maxBodyBytes);
  if (!json.ok) return reject(errorResponse(json.code, requestId));

  const parsed = schema.safeParse(json.value);
  if (!parsed.success) {
    return reject(
      errorResponse("INVALID_FIELD", requestId, toFieldDetails(parsed.error)),
    );
  }
  return { ok: true, body: parsed.data };
}

export async function readMutation<Schema extends z.ZodType>(
  request: Request,
  { schema, maxBodyBytes, ...access }: MutationOptions<Schema>,
): Promise<
  | { ok: true; mutation: MutationCaller & { body: z.output<Schema> } }
  | Rejection
> {
  const authenticated = await authenticateMutation(request, access);
  if (!authenticated.ok) return authenticated;

  const { caller } = authenticated;
  const read = await readValidatedBody(
    request,
    schema,
    caller.requestId,
    maxBodyBytes,
  );
  if (!read.ok) return read;
  return { ok: true, mutation: { ...caller, body: read.body } };
}
