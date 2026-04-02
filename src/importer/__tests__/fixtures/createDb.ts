import Database from 'better-sqlite3';

// Chromium epoch: 1601-01-01 からのマイクロ秒
const CHROMIUM_OFFSET = 11644473600n;

export function dateToChromiumMicros(date: Date): number {
  const unixSeconds = BigInt(Math.floor(date.getTime() / 1000));
  return Number((unixSeconds + CHROMIUM_OFFSET) * 1_000_000n);
}

// テスト用の固定タイムスタンプ
// 2026-01-15T10:30:00.000Z → Chromium micros: 13412946600000000
export const VISIT_TIME_A = dateToChromiumMicros(new Date('2026-01-15T10:30:00.000Z'));
// 2026-01-15T11:00:00.000Z
export const VISIT_TIME_B = dateToChromiumMicros(new Date('2026-01-15T11:00:00.000Z'));
// 2026-01-14T12:00:00.000Z — 範囲外
export const VISIT_TIME_OLD = dateToChromiumMicros(new Date('2026-01-14T12:00:00.000Z'));

export const RANGE_FROM = new Date('2026-01-15T00:00:00.000Z');
export const RANGE_TO   = new Date('2026-01-16T00:00:00.000Z');

/**
 * インメモリではなくファイルとして返す。
 * better-sqlite3 はファイルパスを受け取るため、呼び出し元が tmpdir を管理する。
 */
export function createFixtureDb(dbPath: string): void {
  const db = new Database(dbPath);

  db.exec(`
    CREATE TABLE urls (
      id               INTEGER PRIMARY KEY,
      url              TEXT    NOT NULL,
      title            TEXT    NOT NULL DEFAULT '',
      visit_count      INTEGER NOT NULL DEFAULT 0,
      typed_count      INTEGER NOT NULL DEFAULT 0,
      last_visit_time  INTEGER NOT NULL DEFAULT 0,
      hidden           INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE visits (
      id               INTEGER PRIMARY KEY,
      url              INTEGER NOT NULL REFERENCES urls(id),
      visit_time       INTEGER NOT NULL DEFAULT 0,
      from_visit       INTEGER NOT NULL DEFAULT 0,
      transition       INTEGER NOT NULL DEFAULT 0,
      segment_id       INTEGER NOT NULL DEFAULT 0,
      visit_duration   INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE visit_source (
      id     INTEGER PRIMARY KEY,
      source INTEGER NOT NULL
    );
  `);

  // ── urls ────────────────────────────────────────────────────────────────
  // id=1  visible, local 訪問 (visit_source に行なし → NULL → 'local')
  // id=2  visible, sync 訪問  (visit_source.source=0 → 'sync')
  // id=3  hidden=1 → インポート対象外
  // id=4  visible, 範囲外訪問
  db.prepare(`
    INSERT INTO urls (id, url, title, visit_count, typed_count, last_visit_time, hidden)
    VALUES
      (1, 'https://github.com/orgs/test',          'GitHub',        5, 1, ${VISIT_TIME_A}, 0),
      (2, 'https://stackoverflow.com/questions/42', 'Stack Overflow',2, 0, ${VISIT_TIME_B}, 0),
      (3, 'https://ads.example.com/',               'Ad Page',       1, 0, ${VISIT_TIME_A}, 1),
      (4, 'https://github.com/old-page',            'Old GitHub',    1, 1, ${VISIT_TIME_OLD}, 0)
  `).run();

  // ── visits ───────────────────────────────────────────────────────────────
  // visit_duration はマイクロ秒 (300s = 300_000_000μs, 120s = 120_000_000μs)
  db.prepare(`
    INSERT INTO visits (id, url, visit_time, transition, visit_duration)
    VALUES
      (1, 1, ${VISIT_TIME_A},   1, 300000000),
      (2, 2, ${VISIT_TIME_B},   0, 120000000),
      (3, 3, ${VISIT_TIME_A},   1,  60000000),
      (4, 4, ${VISIT_TIME_OLD}, 1,  50000000)
  `).run();

  // ── visit_source ─────────────────────────────────────────────────────────
  // visit id=1 は行なし → LEFT JOIN で NULL → 'local'
  // visit id=2 は source=0 (SYNCED) → 'sync'
  db.prepare(`
    INSERT INTO visit_source (id, source) VALUES (2, 0)
  `).run();

  db.close();
}
