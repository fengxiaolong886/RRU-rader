import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const schema = readFileSync(new URL('../drizzle/0000_radar_monitor.sql', import.meta.url), 'utf8');
const currentSchema = schema.replaceAll('CREATE TABLE ', 'CREATE TABLE IF NOT EXISTS ')
  .replaceAll('CREATE INDEX ', 'CREATE INDEX IF NOT EXISTS ');

export function openRadarStore(filename) {
  const path = resolve(filename);
  mkdirSync(dirname(path), { recursive: true });
  const database = new DatabaseSync(path);
  database.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');
  database.exec(currentSchema);

  function transaction(run) {
    database.exec('BEGIN IMMEDIATE');
    try {
      const result = run();
      database.exec('COMMIT');
      return result;
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }
  }

  function prepare(sql, params = []) {
    const statement = database.prepare(sql);
    return {
      bind: (...values) => prepare(sql, values),
      all: () => ({ results: statement.all(...params) }),
      first: () => statement.get(...params) ?? null,
      run: () => ({ meta: { changes: statement.run(...params).changes } }),
    };
  }

  return {
    prepare,
    batch: statements => transaction(() => statements.map(statement => statement.run())),
    importSnapshot: snapshot => transaction(() => {
      if (!Array.isArray(snapshot.entries) || !Array.isArray(snapshot.sources) ||
          snapshot.total !== snapshot.entries.length) {
        throw new Error('The export is incomplete or invalid. Import requires the complete API event set.');
      }
      const saveSource = database.prepare(
        'INSERT OR IGNORE INTO radar_sources (id,last_checked,last_success,item_count,error) VALUES (?,?,?,?,?)'
      );
      const sources = new Map();
      for (const source of snapshot.sources) {
        const identity = source.company + '/' + source.name;
        if (sources.has(identity)) throw new Error('Ambiguous event source in export.');
        sources.set(identity, source);
        if (source.lastChecked) {
          saveSource.run(source.id,source.lastChecked,source.lastSuccess,source.count,source.error);
        }
      }
      const saveEntry = database.prepare(
        'INSERT OR IGNORE INTO radar_events (id,source_id,company,published_date,title,summary,url,collected_at) VALUES (?,?,?,?,?,?,?,?)'
      );
      for (const entry of snapshot.entries) {
        const source = sources.get(entry.company + '/' + entry.sourceName);
        if (!source) throw new Error('Event source is absent from the export.');
        saveEntry.run(entry.id,source.id,entry.company,entry.date,entry.title,entry.summary,entry.url,
          source.lastSuccess ?? snapshot.lastSuccess ?? entry.date + 'T00:00:00Z');
      }
    }),
    close: () => database.close(),
  };
}
