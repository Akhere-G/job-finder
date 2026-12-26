import { auth } from "@/lib/auth";
import { limitAuthBody } from "@/lib/auth/limit-auth-body";
import {
  refuseAccountAttempt,
  refuseAuthRequest,
} from "@/lib/auth/refuse-auth-request";

async function handleAuthRequest(request: Request): Promise<Response> {
  const refusal = await refuseAuthRequest(request);
  if (refusal) return refusal;

  const limited = await limitAuthBody(request);
  if (limited instanceof Response) return limited;

  const accountRefusal = await refuseAccountAttempt(limited);
  return accountRefusal ?? auth.handler(limited);
}

export { handleAuthRequest as GET, handleAuthRequest as POST };
