// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createBedrockEmbedder } from "@/lib/embeddings/bedrock-embedder";
import { buildProfileEmbeddingText } from "@/lib/embeddings/embedding-text";
import {
  createFakeBedrockHttp,
  FAKE_CREDENTIALS,
  inputTextOf,
  titanReply,
} from "./fake-bedrock-http";

describe("profile embedding input", () => {
  it("sends no email, phone number, link or name to the provider", async () => {
    const http = createFakeBedrockHttp((request) =>
      titanReply(inputTextOf(request)),
    );
    const embedder = createBedrockEmbedder({
      requestHandler: http.requestHandler,
      credentials: FAKE_CREDENTIALS,
    });
    const text = buildProfileEmbeddingText(
      {
        summary:
          "Jane Doe, backend developer. Email jane.doe@example.com, mobile 07700 900123 or +44 20 7946 0958, portfolio https://janedoe.dev and @janedoe.",
        skills: ["TypeScript", "PostgreSQL"],
        yearsExperience: 3,
      },
      { knownNames: ["Jane Doe", "Jane", "Doe"] },
    );

    await embedder.embed([text]);

    const sent = http.requests.map((request) => request.body).join("\n");
    expect(sent).not.toMatch(/jane/i);
    expect(sent).not.toContain("@");
    expect(sent).not.toContain("900123");
    expect(sent).not.toContain("7946");
    expect(sent).not.toContain("janedoe.dev");
    expect(sent).toContain("backend developer");
    expect(sent).toContain("TypeScript");
  });
});
