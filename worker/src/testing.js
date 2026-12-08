/** Test helpers only: a stand-in for D1 over Node's built-in SQLite. */
import { readFileSync } from 'node:fs';

const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
const schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');

export function fakeD1() {
  const db = new DatabaseSync(':memory:');
  db.exec(schema);
  const prepare = (sql) => {
    let args = [];
    const statement = {
      bind(...values) {
        args = values;
        return statement;
      },
      async first() {
        return db.prepare(sql).get(...args) ?? null;
      },
      async all() {
        return { results: db.prepare(sql).all(...args) };
      },
      async run() {
        return { meta: { changes: Number(db.prepare(sql).run(...args).changes) } };
      },
    };
    return statement;
  };
  return {
    prepare,
    async batch(statements) {
      const results = [];
      db.exec('BEGIN');
      try {
        for (const statement of statements) results.push(await statement.run());
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      return results;
    },
  };
}
