import { auth } from "@/lib/auth";
import { limitAuthBody } from "@/lib/auth/limit-auth-body";
import { refuseAuthRequest } from "@/lib/auth/refuse-auth-request";

async function handleAuthRequest(request: Request): Promise<Response> {
  const refusal = await refuseAuthRequest(request);
  if (refusal) return refusal;

  const limited = await limitAuthBody(request);
  return limited instanceof Response ? limited : auth.handler(limited);
}

export { handleAuthRequest as GET, handleAuthRequest as POST };
