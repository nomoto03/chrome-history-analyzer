import { existsSync, copyFileSync, rmSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import Database from 'better-sqlite3';
import type { HistoryEntry, VisitSource } from '../types/index.js';
import { ConfigError } from '../types/index.js';

const CHROMIUM_EPOCH_OFFSET = 11644473600n;

// visit_source テーブルの raw 値 → VisitSource
// NULL はテーブルに行が存在しない = ローカル閲覧を意味する
function toVisitSource(raw: bigint | null): VisitSource {
  if (raw === null) return 'local';
  switch (Number(raw)) {
    case 0: return 'sync';
    case 2: return 'extension';
    case 3: return 'imported';
    default: return 'local';
  }
}

function chromiumMicrosToDate(micros: bigint): Date {
  const unixSeconds = micros / 1_000_000n - CHROMIUM_EPOCH_OFFSET;
  return new Date(Number(unixSeconds) * 1000);
}

function dateToChromiumMicros(date: Date): bigint {
  const unixSeconds = BigInt(Math.floor(date.getTime() / 1000));
  return (unixSeconds + CHROMIUM_EPOCH_OFFSET) * 1_000_000n;
}

function parseUrl(rawUrl: string): { domain: string; path: string } {
  try {
    const { hostname, pathname } = new URL(rawUrl);
    return { domain: hostname, path: pathname };
  } catch {
    return { domain: '', path: '' };
  }
}

interface RawRow {
  url: string;
  title: string;
  visit_count: bigint;
  typed_count: bigint;
  visit_time: bigint;
  visit_duration: bigint;
  visit_source: bigint | null;
}

const QUERY = `
  SELECT
    u.url,
    u.title,
    u.visit_count,
    u.typed_count,
    v.visit_time,
    v.visit_duration,
    vs.source AS visit_source
  FROM visits v
  JOIN urls u ON v.url = u.id
  LEFT JOIN visit_source vs ON v.id = vs.id
  WHERE u.hidden = 0
    AND v.visit_time >= ?
    AND v.visit_time < ?
  ORDER BY v.visit_time DESC
`;

// Chrome 起動中は WAL モードで DB がロックされるため、
// temp ディレクトリにコピーしてから開く（History-journal も対象）
function copyToTemp(dbPath: string): { tempDir: string; tempDbPath: string } {
  const tempDir = mkdtempSync(join(tmpdir(), 'cha-history-'));
  const tempDbPath = join(tempDir, 'History');
  copyFileSync(dbPath, tempDbPath);
  const journalPath = dbPath + '-journal';
  if (existsSync(journalPath)) {
    copyFileSync(journalPath, tempDbPath + '-journal');
  }
  return { tempDir, tempDbPath };
}

export function importHistory(dbPath: string, from: Date, to: Date): HistoryEntry[] {
  if (!existsSync(dbPath)) {
    throw new ConfigError(`Chrome history DB not found: ${dbPath}`);
  }

  const { tempDir, tempDbPath } = copyToTemp(dbPath);
  const db = new Database(tempDbPath, { readonly: true });
  db.defaultSafeIntegers(true);

  try {
    const rows = db.prepare(QUERY).all(
      dateToChromiumMicros(from),
      dateToChromiumMicros(to),
    ) as RawRow[];

    return rows.map((row) => {
      const { domain, path } = parseUrl(row.url);
      return {
        url: row.url,
        title: row.title,
        visitTime: chromiumMicrosToDate(row.visit_time),
        visitDuration: Number(row.visit_duration) / 1_000_000,
        visitCount: Number(row.visit_count),
        typedCount: Number(row.typed_count),
        source: toVisitSource(row.visit_source),
        domain,
        path,
      };
    });
  } finally {
    db.close();
    rmSync(tempDir, { recursive: true });
  }
}
