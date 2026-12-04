const TEST_DATABASE_SUFFIX = "_test";

export function assertTestDatabaseUrl(url: string | undefined): string {
  if (!url) {
    throw new Error("TEST_DATABASE_URL is not set.");
  }
  if (!new URL(url).pathname.endsWith(TEST_DATABASE_SUFFIX)) {
    throw new Error(
      `TEST_DATABASE_URL must point at a database ending in ${TEST_DATABASE_SUFFIX}.`,
    );
  }
  return url;
}
