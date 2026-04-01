// ── Visit / History ──────────────────────────────────────────────────────────

/** 訪問の発生元 */
export type VisitSource = 'local' | 'sync' | 'extension' | 'imported';

/** Chrome history DB から取り込んだ1訪問レコード */
export interface HistoryEntry {
  url: string;
  title: string;
  /** visits.visit_time をマイクロ秒から変換 */
  visitTime: Date;
  /** 秒単位。visits.visit_duration をマイクロ秒から変換 */
  visitDuration: number;
  /** urls.visit_count */
  visitCount: number;
  /** urls.typed_count — アドレスバーへの直接入力回数 */
  typedCount: number;
  source: VisitSource;
  /** URL からパースして抽出したホスト名 */
  domain: string;
  /** URL のパス部分 */
  path: string;
}

// ── Analysis ─────────────────────────────────────────────────────────────────

/** カテゴリ別集計 */
export interface CategoryStats {
  category: string;
  entryCount: number;
  totalDuration: number;
  /** 全体に対する割合 (0–100) */
  percentage: number;
  /** そのカテゴリ内の上位ドメイン */
  topDomains: string[];
}

/** ドメイン別集計 */
export interface DomainStats {
  domain: string;
  category: string;
  entryCount: number;
  totalDuration: number;
  avgDuration: number;
}

/** 日別内訳 */
export interface DailyStats {
  /** YYYY-MM-DD */
  date: string;
  entryCount: number;
  totalDuration: number;
  topCategories: { category: string; count: number }[];
}

/** Analyzer の出力 */
export interface AnalysisResult {
  period: { start: Date; end: Date };
  totalEntries: number;
  /** 合計閲覧秒数 */
  totalDuration: number;
  byCategory: CategoryStats[];
  /** 上位 N 件 */
  byDomain: DomainStats[];
  dailyBreakdown: DailyStats[];
}

// ── List / Memo ───────────────────────────────────────────────────────────────

/** `cha list` 結果の 1 エントリ（番号付き） */
export interface ListEntry {
  /** 一覧表示時の番号 (1-based) */
  index: number;
  url: string;
  title: string;
  visitTime: Date;
  source: VisitSource;
  category: string;
  categoryDisplayName: string;
  domain: string;
}

/** `cha list` の検索条件（再現性のため ListSession に保存） */
export interface ListQuery {
  days?: number;
  from?: string;
  to?: string;
  cat?: string;
  domain?: string;
}

/** `~/.cha/last-list.json` に保存する list セッション */
export interface ListSession {
  /** ISO 8601 */
  createdAt: string;
  query: ListQuery;
  entries: ListEntry[];
}

/** `cha memo` で Daily Note に追記する 1 エントリ */
export interface MemoEntry {
  url: string;
  title: string;
  comment?: string;
}

// ── Errors ────────────────────────────────────────────────────────────────────

/** 全カスタムエラーの基底クラス */
export class BhcError extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = 'BhcError';
  }
}

/** .env や CLI 引数の設定不備 */
export class ConfigError extends BhcError {
  constructor(message: string) {
    super(message, 'CONFIG_ERROR');
    this.name = 'ConfigError';
  }
}

/** Chrome history DB の読み取り失敗 */
export class ImportError extends BhcError {
  constructor(message: string) {
    super(message, 'IMPORT_ERROR');
    this.name = 'ImportError';
  }
}

/** 集計・分類処理の失敗 */
export class AnalyzeError extends BhcError {
  constructor(message: string) {
    super(message, 'ANALYZE_ERROR');
    this.name = 'AnalyzeError';
  }
}

/** Obsidian Daily Note への書き込み失敗 */
export class OutputError extends BhcError {
  constructor(message: string) {
    super(message, 'OUTPUT_ERROR');
    this.name = 'OutputError';
  }
}
