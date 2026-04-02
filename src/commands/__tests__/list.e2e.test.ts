import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { runListCommand } from '../list.js';
import type { ListOptions } from '../list.js';
import type { ListSession } from '../../types/index.js';
import {
  createFixtureDb,
} from '../../importer/__tests__/fixtures/createDb.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const RULES_PATH = join(__dirname, '../../analyzer/category-rules.json');

let tmpDir: string;
let dbPath: string;
let sessionPath: string;

beforeAll(() => {
  tmpDir = mkdtempSync(join(tmpdir(), 'cha-list-e2e-'));
  dbPath = join(tmpDir, 'History');
  sessionPath = join(tmpDir, 'last-list.json');
  createFixtureDb(dbPath);
});

afterAll(() => {
  rmSync(tmpDir, { recursive: true });
});

// フィクスチャは 2026-01-15 の範囲に収まるよう固定日付で呼ぶ
function captureList(overrides: Partial<ListOptions> = {}): string[] {
  const lines: string[] = [];
  runListCommand({
    dbPath,
    options: { days: 1, all: false, from: '2026-01-15', to: '2026-01-15', ...overrides },
    rulesPath: RULES_PATH,
    sessionPath,
    out: (line) => lines.push(line),
  });
  return lines;
}

describe('cha list (E2E)', () => {
  // ── ヘッダー ───────────────────────────────────────────────────────────────
  it('prints header and separator line', () => {
    const lines = captureList();
    expect(lines[0]).toMatch(/#\s+Time\s+Src\s+Category\s+Title/);
    expect(lines[1]).toMatch(/^─+$/);
  });

  // ── エントリの内容 ────────────────────────────────────────────────────────
  it('shows entry title and domain', () => {
    const output = captureList().join('\n');
    expect(output).toContain('GitHub');
    expect(output).toContain('github.com');
    expect(output).toContain('Stack Overflow');
    expect(output).toContain('stackoverflow.com');
  });

  it('shows correct Src labels (local / sync)', () => {
    const output = captureList().join('\n');
    expect(output).toContain('local');
    expect(output).toContain('sync');
  });

  it('shows category display name in Japanese', () => {
    const output = captureList().join('\n');
    // github.com / stackoverflow.com はどちらも dev → 開発・技術
    expect(output).toContain('開発・技術');
  });

  it('shows sequential 1-based index numbers', () => {
    const lines = captureList();
    // ヘッダー行(0)とセパレータ行(1)を除いた最初のエントリ行に "1" が含まれる
    const entryLines = lines.slice(2).filter((l) => /^\s+\d+\s/.test(l));
    expect(entryLines[0]).toMatch(/^\s+1\s/);
    expect(entryLines[1]).toMatch(/^\s+2\s/);
  });

  // ── last-list.json の保存 ─────────────────────────────────────────────────
  it('saves last-list.json with correct session data', () => {
    captureList();
    const session = JSON.parse(readFileSync(sessionPath, 'utf-8')) as ListSession;

    expect(session.entries).toHaveLength(2);
    // SQL が ORDER BY visit_time DESC なので 11:00 (stackoverflow) が先
    expect(session.entries[0]).toMatchObject({
      index: 1,
      domain: 'stackoverflow.com',
      category: 'dev',
      source: 'sync',
    });
    expect(session.entries[1]).toMatchObject({
      index: 2,
      domain: 'github.com',
      category: 'dev',
      source: 'local',
    });
    expect(session.query).toMatchObject({ from: '2026-01-15', to: '2026-01-15' });
    expect(typeof session.createdAt).toBe('string');
  });

  // ── --domain フィルタ ──────────────────────────────────────────────────────
  it('filters entries by --domain', () => {
    const output = captureList({ domain: 'github.com' }).join('\n');
    expect(output).toContain('GitHub');
    expect(output).not.toContain('Stack Overflow');
  });

  // ── --cat フィルタ ─────────────────────────────────────────────────────────
  it('filters entries by --cat (matched category returns results)', () => {
    const lines = captureList({ cat: 'dev' });
    const output = lines.join('\n');
    expect(output).toContain('GitHub');
    expect(output).toContain('Stack Overflow');
  });

  it('filters entries by --cat (unmatched category returns no entries)', () => {
    const output = captureList({ cat: 'entertainment' }).join('\n');
    expect(output).toContain('No entries found');
  });

  // ── --all: 件数制限なし ────────────────────────────────────────────────────
  it('shows all entries when --all is passed', () => {
    const lines = captureList({ all: true });
    const entryLines = lines.slice(2).filter((l) => /^\s+\d+\s/.test(l));
    // フィクスチャには期間内エントリが 2 件
    expect(entryLines).toHaveLength(2);
  });
});
