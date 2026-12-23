const MAX_NAMES_PER_REQUEST = 10;

export type SecretReader = {
  getParameters(names: string[]): Promise<Record<string, string>>;
};

type SsmSecretRequest = {
  prefix: string;
  names: string[];
};

function normalisePrefix(prefix: string): string {
  if (!prefix.startsWith("/")) {
    throw new Error("The SSM parameter prefix must start with a slash.");
  }
  return prefix.replace(/\/+$/, "");
}

function chunk(names: string[]): string[][] {
  const chunks: string[][] = [];
  for (let start = 0; start < names.length; start += MAX_NAMES_PER_REQUEST) {
    chunks.push(names.slice(start, start + MAX_NAMES_PER_REQUEST));
  }
  return chunks;
}

export async function loadSsmSecrets(
  reader: SecretReader,
  { prefix, names }: SsmSecretRequest,
): Promise<Record<string, string>> {
  const normalisedPrefix = normalisePrefix(prefix);
  const found: Record<string, string> = {};

  for (const group of chunk(names)) {
    const fullNames = group.map((name) => `${normalisedPrefix}/${name}`);
    const values = await reader.getParameters(fullNames);
    for (const name of group) {
      const value = values[`${normalisedPrefix}/${name}`];
      if (value) found[name] = value;
    }
  }

  const missing = names.filter((name) => !found[name]);
  if (missing.length > 0) {
    throw new Error(
      `Missing SSM parameters under ${normalisedPrefix}: ${missing.join(", ")}`,
    );
  }
  return found;
}
