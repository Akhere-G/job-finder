import { sql, type SQL } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { accountFactories } from "./account-factories";
import { captureDatabaseError, CHECK_VIOLATION } from "./database-error";
import {
  parseVectorLiteral,
  sparseVector,
  TEST_EMBEDDED_AT,
  TEST_EMBEDDED_INPUT_HASH,
  TEST_EMBEDDING_DIMENSIONS,
  TEST_EMBEDDING_MODEL,
  toVectorLiteral,
} from "./embedding-vectors";
import { testFactories } from "./factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "./index";

const DATA_EXCEPTION = "22000";
const VECTOR_COLUMN_TYPE = `vector(${TEST_EMBEDDING_DIMENSIONS})`;
const HASH_COLUMN_TYPE = "character(64)";
const TIMESTAMP_COLUMN_TYPE = "timestamp with time zone";

type EmbeddingTableName = "jobs" | "profiles" | "saved_searches";

type EmbeddingFields = {
  embedding?: number[];
  embeddedInputHash?: string;
  embeddingModel?: string;
  embeddedAt?: Date;
};

type EmbeddingTable = {
  name: EmbeddingTableName;
  keyColumn: "id" | "user_id";
  embeddingInputHashNullable: boolean;
  createRow: () => Promise<string>;
};

type ColumnRow = {
  column_name: string;
  column_type: string;
  not_null: boolean;
};

const catalogue = testFactories(testDb);
const accounts = accountFactories(testDb);

const EMBEDDING_TABLES: EmbeddingTable[] = [
  {
    name: "jobs",
    keyColumn: "id",
    embeddingInputHashNullable: false,
    createRow: async () => (await catalogue.jobs.create()).id,
  },
  {
    name: "profiles",
    keyColumn: "user_id",
    embeddingInputHashNullable: true,
    createRow: async () => (await accounts.profiles.create()).userId,
  },
  {
    name: "saved_searches",
    keyColumn: "id",
    embeddingInputHashNullable: true,
    createRow: async () => (await accounts.savedSearches.create()).id,
  },
];

const FULL_EMBEDDING: EmbeddingFields = {
  embedding: sparseVector([[0, 1]]),
  embeddedInputHash: TEST_EMBEDDED_INPUT_HASH,
  embeddingModel: TEST_EMBEDDING_MODEL,
  embeddedAt: TEST_EMBEDDED_AT,
};

const HALF_WRITTEN_EMBEDDINGS: { label: string; fields: EmbeddingFields }[] = [
  {
    label: "a vector with no hash, model or time",
    fields: { embedding: FULL_EMBEDDING.embedding },
  },
  {
    label: "a hash, model and time with no vector",
    fields: {
      embeddedInputHash: FULL_EMBEDDING.embeddedInputHash,
      embeddingModel: FULL_EMBEDDING.embeddingModel,
      embeddedAt: FULL_EMBEDDING.embeddedAt,
    },
  },
];

function assignments(fields: EmbeddingFields): SQL {
  const parts: SQL[] = [];
  if (fields.embedding !== undefined) {
    parts.push(sql`embedding = ${toVectorLiteral(fields.embedding)}::vector`);
  }
  if (fields.embeddedInputHash !== undefined) {
    parts.push(sql`embedded_input_hash = ${fields.embeddedInputHash}`);
  }
  if (fields.embeddingModel !== undefined) {
    parts.push(sql`embedding_model = ${fields.embeddingModel}`);
  }
  if (fields.embeddedAt !== undefined) {
    parts.push(
      sql`embedded_at = ${fields.embeddedAt.toISOString()}::timestamptz`,
    );
  }
  return sql.join(parts, sql`, `);
}

function writeEmbedding(
  table: EmbeddingTable,
  key: string,
  fields: EmbeddingFields,
) {
  return testDb.execute(
    sql`UPDATE ${sql.identifier(table.name)} SET ${assignments(fields)} WHERE ${sql.identifier(table.keyColumn)} = ${key}`,
  );
}

async function embeddingColumnsOf(table: EmbeddingTable): Promise<ColumnRow[]> {
  const result = await testDb.execute<ColumnRow>(sql`
    SELECT a.attname AS column_name,
           format_type(a.atttypid, a.atttypmod) AS column_type,
           a.attnotnull AS not_null
    FROM pg_attribute a
    JOIN pg_class c ON c.oid = a.attrelid
    WHERE c.relnamespace = 'public'::regnamespace
      AND c.relname = ${table.name}
      AND a.attname IN ('embedding_input_hash', 'embedding', 'embedded_input_hash', 'embedding_model', 'embedded_at')
      AND NOT a.attisdropped
    ORDER BY a.attname
  `);
  return result.rows;
}

describe("embedding columns", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  it("has the vector extension installed", async () => {
    const result = await testDb.execute<{ extname: string }>(
      sql`SELECT extname FROM pg_extension WHERE extname = 'vector'`,
    );

    expect(result.rows).toEqual([{ extname: "vector" }]);
  });

  describe.each(EMBEDDING_TABLES)("$name", (table) => {
    it("has the embedding columns with the expected types and nullability", async () => {
      const columns = await embeddingColumnsOf(table);

      expect(columns).toEqual([
        {
          column_name: "embedded_at",
          column_type: TIMESTAMP_COLUMN_TYPE,
          not_null: false,
        },
        {
          column_name: "embedded_input_hash",
          column_type: HASH_COLUMN_TYPE,
          not_null: false,
        },
        {
          column_name: "embedding",
          column_type: VECTOR_COLUMN_TYPE,
          not_null: false,
        },
        {
          column_name: "embedding_input_hash",
          column_type: HASH_COLUMN_TYPE,
          not_null: !table.embeddingInputHashNullable,
        },
        {
          column_name: "embedding_model",
          column_type: "text",
          not_null: false,
        },
      ]);
    });

    it("accepts a row with no embedding at all", async () => {
      const key = await table.createRow();

      const result = await testDb.execute<{ embedding: string | null }>(
        sql`SELECT embedding::text AS embedding FROM ${sql.identifier(table.name)} WHERE ${sql.identifier(table.keyColumn)} = ${key}`,
      );

      expect(result.rows).toEqual([{ embedding: null }]);
    });

    it("stores and returns a complete embedding", async () => {
      const key = await table.createRow();
      const embedding = sparseVector([
        [0, 0.5],
        [7, 0.25],
        [TEST_EMBEDDING_DIMENSIONS - 1, -1],
      ]);

      await writeEmbedding(table, key, { ...FULL_EMBEDDING, embedding });

      const result = await testDb.execute<{
        embedding: string;
        embedded_input_hash: string;
        embedding_model: string;
        embedded_at: Date;
      }>(
        sql`SELECT embedding::text AS embedding, embedded_input_hash, embedding_model, embedded_at FROM ${sql.identifier(table.name)} WHERE ${sql.identifier(table.keyColumn)} = ${key}`,
      );
      const [row] = result.rows;
      expect(parseVectorLiteral(row.embedding)).toEqual(embedding);
      expect(row).toMatchObject({
        embedded_input_hash: TEST_EMBEDDED_INPUT_HASH,
        embedding_model: TEST_EMBEDDING_MODEL,
        embedded_at: TEST_EMBEDDED_AT,
      });
    });

    it.each(HALF_WRITTEN_EMBEDDINGS)("rejects $label", async ({ fields }) => {
      const key = await table.createRow();

      const error = await captureDatabaseError(
        writeEmbedding(table, key, fields),
      );

      expect(error.code).toBe(CHECK_VIOLATION);
      expect(error.constraint).toMatch(/embed/);
    });

    it.each([
      { label: "too few", dimensions: 3 },
      { label: "too many", dimensions: TEST_EMBEDDING_DIMENSIONS + 1 },
    ])("rejects a vector with $label dimensions", async ({ dimensions }) => {
      const key = await table.createRow();

      const error = await captureDatabaseError(
        writeEmbedding(table, key, {
          ...FULL_EMBEDDING,
          embedding: sparseVector([[0, 1]], dimensions),
        }),
      );

      expect(error.code).toBe(DATA_EXCEPTION);
    });
  });

  it("creates no approximate nearest-neighbour index on the three vector columns", async () => {
    const vectorColumns = await testDb.execute<{ table_name: string }>(sql`
      SELECT table_name FROM information_schema.columns
      WHERE table_schema = 'public' AND udt_name = 'vector'
      ORDER BY table_name
    `);
    const approximateIndexes = await testDb.execute<{ index_name: string }>(sql`
      SELECT c.relname AS index_name
      FROM pg_index i
      JOIN pg_class c ON c.oid = i.indexrelid
      JOIN pg_am am ON am.oid = c.relam
      WHERE am.amname IN ('hnsw', 'ivfflat')
    `);

    expect(vectorColumns.rows.map((row) => row.table_name)).toEqual([
      "jobs",
      "profiles",
      "saved_searches",
    ]);
    expect(approximateIndexes.rows).toEqual([]);
  });
});
