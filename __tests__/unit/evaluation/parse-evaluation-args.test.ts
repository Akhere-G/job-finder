import { describe, expect, it } from "vitest";
import { parseEvaluationArgs } from "@/lib/evaluation/parse-evaluation-args";

describe("parseEvaluationArgs", () => {
  it("requires an embedder and names the allowed values", () => {
    expect(() => parseEvaluationArgs(["labels.json"])).toThrow(
      /embedder.*hashing.*bedrock|embedder.*bedrock.*hashing/i,
    );
  });

  it("accepts the hashing embedder", () => {
    expect(
      parseEvaluationArgs(["labels.json", "--embedder", "hashing"]),
    ).toEqual({ labelsPath: "labels.json", embedder: "hashing" });
  });

  it("accepts the bedrock embedder", () => {
    expect(
      parseEvaluationArgs(["labels.json", "--embedder", "bedrock"]),
    ).toEqual({ labelsPath: "labels.json", embedder: "bedrock" });
  });

  it("accepts the embedder flag before the labels path", () => {
    expect(
      parseEvaluationArgs(["--embedder", "bedrock", "labels.json"]),
    ).toEqual({ labelsPath: "labels.json", embedder: "bedrock" });
  });

  it("explains that the labels file path is missing", () => {
    expect(() => parseEvaluationArgs(["--embedder", "hashing"])).toThrow(
      /labels/i,
    );
  });

  it("rejects an extra positional argument and mentions the labels file", () => {
    expect(() =>
      parseEvaluationArgs(["a.json", "b.json", "--embedder", "hashing"]),
    ).toThrow(/labels/i);
  });

  it("rejects an unknown embedder and names it", () => {
    expect(() =>
      parseEvaluationArgs(["labels.json", "--embedder", "openai"]),
    ).toThrow(/embedder.*openai|openai.*embedder/i);
  });
});
