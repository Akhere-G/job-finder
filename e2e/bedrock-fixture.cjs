const { createServer } = process.getBuiltinModule("node:http2");
const { isMainThread } = process.getBuiltinModule("node:worker_threads");

const port = Number(process.env.E2E_BEDROCK_PORT);

const criteria = {
  roles: [
    { title: "Backend Engineer", yearsExperience: 4 },
    { title: "Platform Engineer", yearsExperience: 2 },
  ],
  skills: ["TypeScript", "PostgreSQL"],
  locationHint: "Manchester",
  workModeHint: "hybrid",
};

function converseReply() {
  return {
    output: {
      message: {
        role: "assistant",
        content: [
          {
            toolUse: {
              toolUseId: "playwright-tool-use",
              name: "submit_cv_criteria",
              input: criteria,
            },
          },
        ],
      },
    },
    stopReason: "tool_use",
    usage: { inputTokens: 900, outputTokens: 90, totalTokens: 990 },
    metrics: { latencyMs: 5 },
  };
}

if (isMainThread && port > 0) {
  const server = createServer((request, response) => {
    request.resume();
    request.on("end", () => {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify(converseReply()));
    });
  });
  server.on("error", (error) => {
    if (error.code !== "EADDRINUSE") throw error;
  });
  server.listen(port, "127.0.0.1");
  server.unref();
}
