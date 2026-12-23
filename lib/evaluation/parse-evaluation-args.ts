export const EMBEDDER_CHOICES = ["hashing", "bedrock"] as const;

export type EmbedderChoice = (typeof EMBEDDER_CHOICES)[number];

export type EvaluationArgs = {
  labelsPath: string;
  embedder: EmbedderChoice;
};

const EMBEDDER_FLAG = "--embedder";

const LABELS_PATH_MESSAGE =
  "Pass exactly one path to the labels file as a positional argument.";

function toEmbedderChoice(value: string | undefined): EmbedderChoice {
  const choice = EMBEDDER_CHOICES.find((candidate) => candidate === value);
  if (choice) return choice;
  throw new Error(
    `Unknown embedder: ${value ?? "(none)"}. Use ${EMBEDDER_CHOICES.join(" or ")}.`,
  );
}

export function parseEvaluationArgs(args: readonly string[]): EvaluationArgs {
  let labelsPath: string | undefined;
  let embedder: EmbedderChoice | undefined;
  for (let index = 0; index < args.length; index++) {
    if (args[index] === EMBEDDER_FLAG) {
      embedder = toEmbedderChoice(args[++index]);
    } else if (labelsPath === undefined) {
      labelsPath = args[index];
    } else {
      throw new Error(LABELS_PATH_MESSAGE);
    }
  }
  if (!labelsPath) throw new Error(LABELS_PATH_MESSAGE);
  if (!embedder) {
    throw new Error(
      `Pass --embedder ${EMBEDDER_CHOICES.join(" or ")} (the embedder is required).`,
    );
  }
  return { labelsPath, embedder };
}
