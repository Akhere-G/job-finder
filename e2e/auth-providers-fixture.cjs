const { appendFileSync } = process.getBuiltinModule("node:fs");

const emailUrl = "https://api.resend.com/emails";
const tokenUrl = "https://oauth2.googleapis.com/token";
const providerHosts = new Set([
  "accounts.google.com",
  "api.resend.com",
  "oauth2.googleapis.com",
  "openidconnect.googleapis.com",
  "www.googleapis.com",
]);
const tokenLifetimeSeconds = 3600;
const forward = globalThis.fetch;

function encodeSegment(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function googleTokens(email) {
  const issuedAt = Math.floor(Date.now() / 1000);
  const idToken = [
    encodeSegment({ alg: "RS256", kid: "playwright-key" }),
    encodeSegment({
      iss: "https://accounts.google.com",
      aud: process.env.GOOGLE_CLIENT_ID,
      sub: email,
      email,
      email_verified: true,
      name: "Playwright Candidate",
      given_name: "Playwright",
      family_name: "Candidate",
      iat: issuedAt,
      exp: issuedAt + tokenLifetimeSeconds,
    }),
    "signature",
  ].join(".");

  return {
    access_token: "playwright-google-access-token",
    token_type: "Bearer",
    expires_in: tokenLifetimeSeconds,
    scope: "openid email profile",
    id_token: idToken,
  };
}

async function requestBody(request, init) {
  return request ? request.clone().text() : String(init.body);
}

function recordEmail(body) {
  const outbox = process.env.E2E_EMAIL_OUTBOX;
  if (outbox) appendFileSync(outbox, `${body}\n`);
}

globalThis.fetch = async (input, init) => {
  const request = input instanceof Request ? input : undefined;
  const url = new URL(request ? request.url : input);
  if (url.href === emailUrl) {
    recordEmail(JSON.stringify(JSON.parse(await requestBody(request, init))));
    return Response.json({ id: "playwright-email" });
  }
  if (url.href === tokenUrl) {
    const body = await requestBody(request, init);
    return Response.json(googleTokens(new URLSearchParams(body).get("code")));
  }
  if (providerHosts.has(url.hostname)) {
    throw new Error(`Unexpected provider request to ${url.hostname}`);
  }
  return forward(input, init);
};
