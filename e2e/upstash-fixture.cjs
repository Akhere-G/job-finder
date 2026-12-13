const { createHmac } = process.getBuiltinModule("node:crypto");

const fixtureOrigin = "https://127.0.0.1:1";
const limitedIp = "203.0.113.21";
const request = globalThis.fetch;

function counterResult(command) {
  const [operation, , keyCount, key, limit, window] = command;
  if (
    !["eval", "evalsha"].includes(operation.toLowerCase()) ||
    keyCount !== 1
  ) {
    throw new Error("Expected a single-key Upstash rate-limit command");
  }

  const limitedIdentifier = createHmac("sha256", process.env.RATE_LIMIT_SECRET)
    .update(limitedIp)
    .digest("hex");
  const blocked =
    window === 86_400_000 && key.split(":").includes(limitedIdentifier);
  return { result: [blocked ? limit + 1 : 1, limit] };
}

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.origin !== fixtureOrigin) return request(input, init);

  const command = JSON.parse(init.body);
  return Response.json(
    Array.isArray(command[0])
      ? command.map(counterResult)
      : counterResult(command),
  );
};
