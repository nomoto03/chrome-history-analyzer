import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { importHistory } from '../index.js';
import { ConfigError } from '../../types/index.js';
import {
  createFixtureDb,
  RANGE_FROM,
  RANGE_TO,
  VISIT_TIME_A,
} from './fixtures/createDb.js';

let tmpDir: string;
let dbPath: string;

beforeAll(() => {
  tmpDir = mkdtempSync(join(tmpdir(), 'cha-test-'));
  dbPath = join(tmpDir, 'History');
  createFixtureDb(dbPath);
});

afterAll(() => {
  rmSync(tmpDir, { recursive: true });
});

describe('importHistory', () => {
  // ── 1. 正常系: 期間指定で HistoryEntry[] が返る ─────────────────────────
  it('returns entries within the specified period', () => {
    const entries = importHistory(dbPath, RANGE_FROM, RANGE_TO);

    // 範囲内の visible なエントリは visit id=1 (github) と id=2 (stackoverflow) の2件
    expect(entries).toHaveLength(2);
    const urls = entries.map((e) => e.url);
    expect(urls).toContain('https://github.com/orgs/test');
    expect(urls).toContain('https://stackoverflow.com/questions/42');
  });

  // ── 2. visit_source が NULL → source: 'local' ────────────────────────────
  it('maps NULL visit_source to "local"', () => {
    const entries = importHistory(dbPath, RANGE_FROM, RANGE_TO);
    const github = entries.find((e) => e.domain === 'github.com');

    expect(github).toBeDefined();
    expect(github!.source).toBe('local');
  });

  // ── 3. visit_source が 0 (SYNCED) → source: 'sync' ──────────────────────
  it('maps visit_source=0 to "sync"', () => {
    const entries = importHistory(dbPath, RANGE_FROM, RANGE_TO);
    const so = entries.find((e) => e.domain === 'stackoverflow.com');

    expect(so).toBeDefined();
    expect(so!.source).toBe('sync');
  });

  // ── 4. Chromium epoch → Date 変換が正しい ────────────────────────────────
  it('converts Chromium epoch microseconds to the correct Date', () => {
    const entries = importHistory(dbPath, RANGE_FROM, RANGE_TO);
    const github = entries.find((e) => e.domain === 'github.com');

    // VISIT_TIME_A は 2026-01-15T10:30:00.000Z に対応する Chromium micros
    const expectedDate = new Date('2026-01-15T10:30:00.000Z');
    expect(github!.visitTime).toEqual(expectedDate);
  });

  // ── 5. visit_duration マイクロ秒 → 秒変換 ───────────────────────────────
  it('converts visit_duration from microseconds to seconds', () => {
    const entries = importHistory(dbPath, RANGE_FROM, RANGE_TO);
    const github = entries.find((e) => e.domain === 'github.com');
    const so     = entries.find((e) => e.domain === 'stackoverflow.com');

    // fixture: github=300_000_000μs → 300s, stackoverflow=120_000_000μs → 120s
    expect(github!.visitDuration).toBe(300);
    expect(so!.visitDuration).toBe(120);
  });

  // ── 6. hidden=1 のエントリは除外される ───────────────────────────────────
  it('excludes entries where urls.hidden = 1', () => {
    const entries = importHistory(dbPath, RANGE_FROM, RANGE_TO);
    const hidden = entries.find((e) => e.domain === 'ads.example.com');

    expect(hidden).toBeUndefined();
  });

  // ── 7. DBファイルが存在しない → ConfigError ──────────────────────────────
  it('throws ConfigError when the DB file does not exist', () => {
    expect(() =>
      importHistory('/nonexistent/path/History', RANGE_FROM, RANGE_TO),
    ).toThrow(ConfigError);
  });
});
