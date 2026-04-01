# アーキテクチャ設計

## パイプライン概要

```
Chrome History DB (.env で指定)
        │
        ▼
  ┌─────────────┐
  │  Importer    │  SQLite読取 → HistoryEntry[]
  └──────┬──────┘
         │
         ▼
  ┌─────────────┐
  │  Analyzer    │  集計・分類・時系列分析
  └──────┬──────┘
         │
         ├──→ Obsidian Daily Note (Markdown追記)
         │
         └──→ (Phase 3) Web Dashboard
```

## データフロー

### 1. Import ステージ

**入力**: Chrome history DB (SQLiteファイル)
**出力**: `HistoryEntry[]`

- Chrome がDBをロックしている場合があるため、ファイルをtempディレクトリにコピーしてから読み取る
- `urls` テーブルと `visits` テーブルをJOINして取得
- 取得期間はCLI引数で指定（デフォルト: 直近7日間）

```typescript
interface HistoryEntry {
  url: string;
  title: string;
  visitTime: Date;          // visits.visit_time をマイクロ秒からDateに変換
  visitDuration: number;    // 秒単位。visits.visit_duration をマイクロ秒から変換
  visitCount: number;       // urls.visit_count
  typedCount: number;       // urls.typed_count (アドレスバーに直接入力した回数)
  source: VisitSource;      // 訪問元 (local / sync / extension / imported)
  domain: string;           // URLからパースして抽出
  path: string;             // URLのパス部分
}

/** 訪問の発生元 */
type VisitSource = 'local' | 'sync' | 'extension' | 'imported';
```

### 2. Analyze ステージ

**入力**: `HistoryEntry[]`
**出力**: `AnalysisResult`

#### 2-a. カテゴリ分類 (Phase 1: ルールベース)

- `docs/category-rules.md` に定義されたドメイン→カテゴリのマッピングを適用
- マッチしないドメインは `"other"` カテゴリに分類
- Phase 2 で `cha analyze` の結果をClaude Codeに渡し、未分類ドメインのルール追加を依頼してルールを育てる

#### 2-b. 集計

```typescript
interface AnalysisResult {
  period: { start: Date; end: Date };
  totalEntries: number;
  totalDuration: number;           // 合計閲覧秒数

  byCategory: CategoryStats[];     // カテゴリ別の統計
  byDomain: DomainStats[];         // ドメイン別の統計（上位N件）
  dailyBreakdown: DailyStats[];    // 日別の内訳
}

interface CategoryStats {
  category: string;
  entryCount: number;
  totalDuration: number;
  percentage: number;              // 全体に対する割合
  topDomains: string[];            // そのカテゴリ内の上位ドメイン
}

interface DomainStats {
  domain: string;
  category: string;
  entryCount: number;
  totalDuration: number;
  avgDuration: number;
}

interface DailyStats {
  date: string;                    // YYYY-MM-DD
  entryCount: number;
  totalDuration: number;
  topCategories: { category: string; count: number }[];
}
```

### 3. Output ステージ

**入力**: `AnalysisResult`
**出力**: Obsidian Daily Note への追記 (Markdown)

- 出力フォーマットの詳細は `docs/obsidian-integration.md` を参照
- 既存のDaily Noteファイルがあれば指定セクションに追記
- ファイルがなければ新規作成

### 4. List / Memo フロー

`cha list` → `cha memo` の連携で使う。list の結果を一時ファイルに保存し、memo で参照する。

```typescript
/** list 実行結果の1エントリ（番号付き） */
interface ListEntry {
  index: number;              // 一覧表示時の番号 (1-based)
  url: string;
  title: string;
  visitTime: Date;
  source: VisitSource;        // local / sync / extension / imported
  category: string;
  categoryDisplayName: string;
  domain: string;
}

/** list セッション（一時ファイルに保存） */
interface ListSession {
  createdAt: string;          // ISO 8601
  query: {                    // 実行時の検索条件（再現性のため保存）
    days?: number;
    from?: string;
    to?: string;
    cat?: string;
    domain?: string;
  };
  entries: ListEntry[];
}

/** memo で追記するエントリ */
interface MemoEntry {
  url: string;
  title: string;
  comment?: string;
}
```

一時ファイルのパス: `~/.cha/last-list.json`
- `cha list` を実行するたびに上書き
- `cha memo` は最新の `last-list.json` を読み取る
- ファイルが存在しない場合は「先に cha list を実行してください」とエラー表示

## CLIインターフェース

### コマンド一覧

| コマンド | 説明 |
|---------|------|
| `cha list` | 履歴を一覧表示する（メインの閲覧コマンド） |
| `cha memo` | list の番号を指定してDaily Noteにメモ追記 |
| `cha run` | 履歴を分析してDaily Noteにサマリーを出力 |
| `cha analyze` | 分析結果をJSON形式で標準出力 |
| `cha categories` | カテゴリ分類ルールの確認・テスト |

### cha list — 履歴一覧

```bash
# 今日の履歴を一覧表示
cha list

# 直近7日間
cha list --days 7

# カテゴリでフィルタ
cha list --days 7 --cat dev

# ドメインでフィルタ
cha list --days 3 --domain github.com

# 全件表示（デフォルトは上位50件）
cha list --days 1 --all
```

出力フォーマット:
```
 #   Time   Src    Category  Title
──────────────────────────────────────────────────────
 1   18:42  local  開発      Vitest - Next Generation Testing Framework
                             vitest.dev/guide/
 2   18:15  sync   開発      TypeScript 5.8 リリースノート
                             devblogs.microsoft.com/typescript/...
 3   17:50  sync   エンタメ   【2026春アニメ】今期おすすめランキング
                             youtube.com/watch?v=...
```

Src列の表示: `local` = このPC, `sync` = 他デバイスから同期, `ext` = 拡張機能, `import` = 他ブラウザ

list を実行すると、番号とエントリの対応を一時ファイル (`~/.cha/last-list.json`) に保存する。
この一時データは次に list を実行するまで保持され、memo コマンドから参照される。

### cha memo — メモ追記

list の番号を使ってDaily Noteにメモを追記する。list を先に実行しておく必要がある。

```bash
# 1件追加（コメント付き）
cha memo 1 --comment "テスト設計の参考"

# 複数件まとめて追加（同じコメントが全件に付く）
cha memo 2 5 7 --comment "今作ってるツールの参考"

# コメントなしでも追加可能
cha memo 4

# URL直接指定も可能（listを使わない場合）
cha memo --url "https://example.com/article" --comment "後で読む"
```

### cha run — サマリー出力

```bash
# 直近7日間の履歴を分析してObsidianに出力
cha run

# 期間指定
cha run --days 30
cha run --from 2026-03-01 --to 2026-03-31

# Obsidian vault パスを上書き
cha run --vault-path /path/to/vault
```

### cha analyze — JSON出力

```bash
# 分析のみ（Obsidian出力なし、標準出力にJSON）
cha analyze --days 7
cha analyze --from 2026-02-01 --to 2026-03-31
```

### cha categories — ルール確認

```bash
cha categories --list
cha categories --test "https://github.com/example/repo"
```

### 共通オプション

| オプション | 説明 | デフォルト |
|-----------|------|-----------|
| `--days <n>` | 対象日数 | 1 (list), 7 (run/analyze) |
| `--from <date>` | 開始日 (YYYY-MM-DD) | - |
| `--to <date>` | 終了日 (YYYY-MM-DD) | 今日 |
| `--vault-path <path>` | Obsidian vault パス | .envの値 |
| `--cat <id>` | カテゴリでフィルタ | - |
| `--domain <domain>` | ドメインでフィルタ | - |

## エラーハンドリング方針

- Chrome history DB が見つからない → `ConfigError` をthrow、.envの設定を確認するようメッセージ表示
- Chrome がDBをロック中 → コピーに失敗した場合、Chrome を閉じるかプロファイルを確認するようガイド
- Obsidian vault が見つからない → `ConfigError`、パスの確認を促す
- Daily Note の書き込み失敗 → `OutputError`、パーミッションの確認を促す

カスタムエラークラス:
```typescript
class BhcError extends Error {
  constructor(message: string, public readonly code: string) {
    super(message);
    this.name = 'BhcError';
  }
}

class ConfigError extends BhcError {
  constructor(message: string) {
    super(message, 'CONFIG_ERROR');
    this.name = 'ConfigError';
  }
}

class ImportError extends BhcError { /* ... */ }
class AnalyzeError extends BhcError { /* ... */ }
class OutputError extends BhcError { /* ... */ }
```