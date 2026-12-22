import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  char,
  check,
  text,
  timestamp,
  vector,
} from "drizzle-orm/pg-core";

export const EMBEDDING_DIMENSIONS = 1024;
export const EMBEDDING_HASH_LENGTH = 64;

const EMBEDDING_RESULT_COLUMN_COUNT = 4;

export const embeddingFields = {
  embedding: vector("embedding", { dimensions: EMBEDDING_DIMENSIONS }),
  embeddedInputHash: char("embedded_input_hash", {
    length: EMBEDDING_HASH_LENGTH,
  }),
  embeddingModel: text("embedding_model"),
  embeddedAt: timestamp("embedded_at", { withTimezone: true }),
};

export function embeddingAllOrNone(
  constraintName: string,
  table: Record<keyof typeof embeddingFields, AnyPgColumn>,
) {
  return check(
    constraintName,
    sql`num_nonnulls(${table.embedding}, ${table.embeddedInputHash}, ${table.embeddingModel}, ${table.embeddedAt}) IN (0, ${sql.raw(String(EMBEDDING_RESULT_COLUMN_COUNT))})`,
  );
}
