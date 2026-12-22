import { sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

export type EmbeddableTable = {
  embedding: AnyPgColumn;
  embeddingInputHash: AnyPgColumn;
  embeddedInputHash: AnyPgColumn;
  embeddingModel: AnyPgColumn;
};

export function hasValidEmbedding(table: EmbeddableTable, model: string): SQL {
  return sql`(${table.embedding} IS NOT NULL AND ${table.embeddedInputHash} = ${table.embeddingInputHash} AND ${table.embeddingModel} = ${model})`;
}
