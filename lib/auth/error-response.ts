type AuthError = { status: number; code: string; message: string };

export function authErrorResponse(
  { status, code, message }: AuthError,
  requestId: string,
  extraHeaders: Record<string, string> = {},
): Response {
  return Response.json(
    { code, message },
    {
      status,
      headers: {
        ...extraHeaders,
        "Cache-Control": "no-store",
        "x-request-id": requestId,
      },
    },
  );
}
