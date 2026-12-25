import { sql, type SQL } from "drizzle-orm";

export function sqlTextList(values: readonly string[]): SQL {
  const quoted: string[] = [];
  for (const value of values) {
    quoted.push(`'${value.replaceAll("'", "''")}'`);
  }
  return sql.raw(quoted.join(", "));
}

export function sqlNumber(value: number): SQL {
  return sql.raw(String(value));
}

export function sqlNumberList(values: readonly number[]): SQL {
  return sql.raw(values.join(", "));
}
