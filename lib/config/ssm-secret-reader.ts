import {
  GetParametersCommand,
  SSMClient,
  type SSMClientConfig,
} from "@aws-sdk/client-ssm";
import type { SecretReader } from "./load-ssm-secrets";

const SSM_REGION = "eu-west-2";

export type SsmSecretReaderOptions = Pick<
  SSMClientConfig,
  "requestHandler" | "credentials"
>;

export function createSsmSecretReader(
  options: SsmSecretReaderOptions = {},
): SecretReader {
  const client = new SSMClient({ ...options, region: SSM_REGION });

  async function getParameters(
    names: string[],
  ): Promise<Record<string, string>> {
    const output = await client.send(
      new GetParametersCommand({ Names: names, WithDecryption: true }),
    );
    const values: Record<string, string> = {};
    for (const parameter of output.Parameters ?? []) {
      if (parameter.Name && parameter.Value !== undefined) {
        values[parameter.Name] = parameter.Value;
      }
    }
    return values;
  }

  return { getParameters };
}
