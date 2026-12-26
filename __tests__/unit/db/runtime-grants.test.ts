import { getTableName, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import * as schema from "../../../db/schema";
import {
  RUNTIME_TABLE_GRANTS,
  runtimeGrantStatements,
} from "../../../db/runtime-grants";

function schemaTableNames(): string[] {
  const names: string[] = [];
  for (const value of Object.values(schema)) {
    if (is(value, PgTable)) names.push(getTableName(value));
  }
  return names.sort();
}

describe("runtime database grants", () => {
  it("decide the web runtime's access for every table in the schema, and only those", () => {
    expect(Object.keys(RUNTIME_TABLE_GRANTS).sort()).toEqual(
      schemaTableNames(),
    );
  });

  it("grant each table's privileges to the named role", () => {
    const rendered = runtimeGrantStatements("app_role");

    expect(rendered).toContain(
      'GRANT SELECT, UPDATE ON TABLE "public"."notifications" TO "app_role"',
    );
    expect(rendered).toContain(
      'GRANT SELECT ON TABLE "public"."jobs" TO "app_role"',
    );
  });

  it("refuse a role name that is not a plain identifier", () => {
    expect(() => runtimeGrantStatements('app"; DROP TABLE jobs; --')).toThrow(
      "role",
    );
  });
});
