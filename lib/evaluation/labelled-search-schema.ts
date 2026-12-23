import * as z from "zod";
import { providerEnum } from "@/db/enums";
import { searchCriteriaSchema } from "@/lib/search/criteria";

const MAX_RELEVANCE = 2;

const relevanceLabelSchema = z.strictObject({
  source: z.enum(providerEnum.enumValues),
  externalId: z.string().min(1),
  relevance: z.number().int().min(0).max(MAX_RELEVANCE),
});

function findDuplicate(values: readonly string[]): string | undefined {
  const seen = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) return value;
    seen.add(value);
  }
}

const labelledSearchSchema = z
  .strictObject({
    id: z.string().min(1),
    description: z.string().min(1),
    criteria: searchCriteriaSchema,
    labels: z.array(relevanceLabelSchema),
  })
  .superRefine((search, ctx) => {
    const duplicate = findDuplicate(
      search.labels.map((label) => `${label.source}:${label.externalId}`),
    );
    if (duplicate) {
      ctx.addIssue({
        code: "custom",
        path: ["labels"],
        message: `Job ${duplicate} is labelled more than once.`,
      });
    }
  });

export const labelledSearchSetSchema = z
  .object({ searches: z.array(labelledSearchSchema).min(1) })
  .superRefine((set, ctx) => {
    const duplicate = findDuplicate(set.searches.map((search) => search.id));
    if (duplicate) {
      ctx.addIssue({
        code: "custom",
        path: ["searches"],
        message: `Search id ${duplicate} is used more than once.`,
      });
    }
  });

export type LabelledSearch = z.infer<typeof labelledSearchSchema>;
