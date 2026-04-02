import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { importHistory } from '../importer/index.js';
import { classifyDomain, loadRules } from '../analyzer/index.js';
import type { CategoryRule } from '../analyzer/index.js';
import type { ListEntry, ListSession, ListQuery, VisitSource } from '../types/index.js';

// ── 型定義 ────────────────────────────────────────────────────────────────────

export interface ListOptions {
  days: number;
  from?: string;
  to?: string;
  cat?: string;
  domain?: string;
  all: boolean;
}

export interface RunListParams {
  dbPath: string;
  options: ListOptions;
  rulesPath: string;
  sessionPath: string;
  out: (line: string) => void;
}

// ── テーブルレイアウト定数 ─────────────────────────────────────────────────────
// 各カラムの表示幅 (全角文字を2としてカウント)
const W_IDX  = 3;   // インデックス番号 (右詰)
const W_TIME = 5;   // HH:MM
const W_SRC  = 6;   // local / sync / ext / import
const W_CAT  = 14;  // カテゴリ表示名 (全角考慮)
// Titleカラムの先頭オフセット = 1 + W_IDX + 2 + W_TIME + 2 + W_SRC + 2 + W_CAT + 2
const TITLE_OFFSET = 1 + W_IDX + 2 + W_TIME + 2 + W_SRC + 2 + W_CAT + 2; // = 37
const SEPARATOR = '─'.repeat(TITLE_OFFSET + 20);

// ── ユーティリティ ────────────────────────────────────────────────────────────

/** 全角・半角を考慮した表示幅を返す */
function displayWidth(str: string): number {
  let w = 0;
  for (const ch of str) {
    const cp = ch.codePointAt(0) ?? 0;
    w += isFullWidth(cp) ? 2 : 1;
  }
  return w;
}

function isFullWidth(cp: number): boolean {
  return (
    (cp >= 0x1100 && cp <= 0x115F) ||
    (cp >= 0x2E80 && cp <= 0x303E) ||
    (cp >= 0x3040 && cp <= 0xA4CF) ||
    (cp >= 0xAC00 && cp <= 0xD7A3) ||
    (cp >= 0xF900 && cp <= 0xFAFF) ||
    (cp >= 0xFE10 && cp <= 0xFE6B) ||
    (cp >= 0xFF01 && cp <= 0xFF60) ||
    (cp >= 0xFFE0 && cp <= 0xFFE6) ||
    (cp >= 0x20000 && cp <= 0x3FFFD)
  );
}

/** 表示幅 targetW になるよう末尾にスペースを補う */
function padEnd(str: string, targetW: number): string {
  const w = displayWidth(str);
  return str + ' '.repeat(Math.max(0, targetW - w));
}

/** HH:MM 形式 (ローカル時刻) */
function formatTime(date: Date): string {
  return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
}

/** VisitSource → Src列ラベル */
function formatSrc(source: VisitSource): string {
  switch (source) {
    case 'local':     return 'local';
    case 'sync':      return 'sync';
    case 'extension': return 'ext';
    case 'imported':  return 'import';
  }
}

// ── 表示フォーマット ──────────────────────────────────────────────────────────

function formatHeader(): string {
  const idx = '#'.padStart(W_IDX);
  const time = 'Time'.padEnd(W_TIME);
  const src  = 'Src'.padEnd(W_SRC);
  const cat  = padEnd('Category', W_CAT);
  return ` ${idx}  ${time}  ${src}  ${cat}  Title`;
}

/** エントリ1件を [タイトル行, ドメイン行] として返す */
function formatEntry(entry: ListEntry): [string, string] {
  const idx  = entry.index.toString().padStart(W_IDX);
  const time = formatTime(new Date(entry.visitTime));
  const src  = formatSrc(entry.source).padEnd(W_SRC);
  const cat  = padEnd(entry.categoryDisplayName, W_CAT);
  const titleLine  = ` ${idx}  ${time}  ${src}  ${cat}  ${entry.title}`;
  const domainLine = ' '.repeat(TITLE_OFFSET) + entry.domain;
  return [titleLine, domainLine];
}

// ── 日付範囲計算 ──────────────────────────────────────────────────────────────

function computeDateRange(options: ListOptions): { from: Date; to: Date } {
  if (options.from !== undefined) {
    // YYYY-MM-DD を UTC 深夜0時として解釈
    const from = new Date(options.from + 'T00:00:00Z');
    const toBase = options.to !== undefined
      ? new Date(options.to + 'T00:00:00Z')
      : from;
    // --to は当日を含む (exclusive upperbound = +1日)
    const to = new Date(toBase.getTime() + 86_400_000);
    return { from, to };
  }

  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const from = new Date(todayUtc - (options.days - 1) * 86_400_000);
  const to   = new Date(todayUtc + 86_400_000);
  return { from, to };
}

// ── セッション保存 ────────────────────────────────────────────────────────────

function saveSession(session: ListSession, sessionPath: string): void {
  mkdirSync(dirname(sessionPath), { recursive: true });
  writeFileSync(sessionPath, JSON.stringify(session, null, 2), 'utf-8');
}

// ── メイン ────────────────────────────────────────────────────────────────────

export function runListCommand({
  dbPath,
  options,
  rulesPath,
  sessionPath,
  out,
}: RunListParams): ListSession {
  const { from, to } = computeDateRange(options);
  const rawEntries = importHistory(dbPath, from, to);
  const rules: CategoryRule[] = loadRules(rulesPath);

  // CategoryRule を id → displayName のマップに変換して O(1) 参照できるようにする
  const displayNames = new Map(rules.map((r) => [r.id, r.displayName]));

  let entries: ListEntry[] = rawEntries.map((entry, i) => {
    const category = classifyDomain(entry.domain, rules, entry.path);
    return {
      index: i + 1,
      url: entry.url,
      title: entry.title,
      visitTime: entry.visitTime,
      source: entry.source,
      category,
      categoryDisplayName: displayNames.get(category) ?? 'その他',
      domain: entry.domain,
    };
  });

  if (options.cat !== undefined) {
    entries = entries.filter((e) => e.category === options.cat);
  }
  if (options.domain !== undefined) {
    entries = entries.filter((e) => e.domain === options.domain);
  }

  if (!options.all) {
    entries = entries.slice(0, 50);
  }

  // フィルタ後に番号を振り直す
  entries = entries.map((e, i) => ({ ...e, index: i + 1 }));

  // 出力
  out(formatHeader());
  out(SEPARATOR);

  if (entries.length === 0) {
    out('No entries found for the specified period.');
  } else {
    for (const entry of entries) {
      const [titleLine, domainLine] = formatEntry(entry);
      out(titleLine);
      out(domainLine);
    }
  }

  // セッション保存
  const query: ListQuery = { days: options.days };
  if (options.from !== undefined) query.from = options.from;
  if (options.to !== undefined)   query.to   = options.to;
  if (options.cat !== undefined)  query.cat  = options.cat;
  if (options.domain !== undefined) query.domain = options.domain;

  const session: ListSession = {
    createdAt: new Date().toISOString(),
    query,
    entries,
  };
  saveSession(session, sessionPath);
  return session;
}
