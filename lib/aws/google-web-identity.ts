import { fromWebToken } from "@aws-sdk/credential-provider-web-identity";

export const WEB_IDENTITY_AUDIENCE = "sts.amazonaws.com";

const METADATA_IDENTITY_URL =
  "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity";
const METADATA_TIMEOUT_MS = 2000;
const ROLE_SESSION_NAME = "buzzscout-web";

export class GoogleIdentityTokenError extends Error {}

export async function fetchGoogleIdentityToken(
  audience: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const url = new URL(METADATA_IDENTITY_URL);
  url.searchParams.set("audience", audience);
  const response = await fetchImpl(url, {
    headers: { "Metadata-Flavor": "Google" },
    signal: AbortSignal.timeout(METADATA_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new GoogleIdentityTokenError(
      `Metadata server answered ${response.status}`,
    );
  }
  return response.text();
}

export function googleWebIdentityCredentials(roleArn: string, region: string) {
  return async () => {
    const webIdentityToken = await fetchGoogleIdentityToken(
      WEB_IDENTITY_AUDIENCE,
    );
    return fromWebToken({
      roleArn,
      webIdentityToken,
      roleSessionName: ROLE_SESSION_NAME,
      clientConfig: { region },
    })();
  };
}
