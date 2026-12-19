/**
 * Writes supabase/seed.sql from the static catalog and error patterns.
 *   npm run db:seed-sql            # write the file
 *   npm run db:seed-sql -- --check # exit 1 if the file is out of date (CI)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { buildSeedSql, curatedRows, errorPatternRows } from "../lib/catalog-rows";
import { hasFlag } from "./env";

const target = "supabase/seed.sql";
const repos = curatedRows();
const errors = errorPatternRows();
const sql = buildSeedSql(repos, errors);

if (hasFlag("--check")) {
  let current = "";
  try {
    current = readFileSync(target, "utf8");
  } catch {
    // missing file counts as out of date
  }
  if (current !== sql) {
    console.error(`${target} is out of date. Run: npm run db:seed-sql`);
    process.exit(1);
  }
  console.log(`${target} is up to date (${repos.length} repos, ${errors.length} error patterns).`);
} else {
  writeFileSync(target, sql);
  console.log(`Wrote ${target}: ${repos.length} repos, ${errors.length} error patterns.`);
}
