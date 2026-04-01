# Chrome History Analyzer

ブラウザの閲覧履歴を取り込み、傾向分析とObsidian Daily Noteへのメモ出力を行うCLIツール。

## 技術スタック

- **言語**: TypeScript (ES2022, strict mode)
- **ランタイム**: Node.js >= 20
- **DB**: better-sqlite3 (Chrome history DB読取 & 内部ストア)
- **テスト**: Vitest
- **ビルド**: tsx (開発時) / tsup (ビルド)
- **CLI**: commander (サブコマンド定義)
- **設定**: dotenv (.env読込)
- **リンター**: ESLint + Prettier

## ディレクトリ構成

```
src/
  importer/    # Chrome history DB → HistoryEntry[]
  analyzer/    # ドメイン集計・カテゴリ分類・時系列分析
  output/      # Markdown生成・Obsidian Daily Note追記
  dashboard/   # (Phase 3) Web UI for analytics
  config/      # .env読込・CLI引数パース
  types/       # 共有型定義
docs/          # 詳細設計ドキュメント（実装時に参照）
```

## コーディング規約

- **命名**: camelCase (変数・関数), PascalCase (型・クラス), UPPER_SNAKE (定数)
- **エラーハンドリング**: カスタムエラークラスを使用。try-catchは境界層のみ。内部関数はエラーをthrow。
- **関数**: 1関数1責務。30行を超えたら分割を検討。
- **インポート**: Node.js組込みは `node:` prefix を使う (`import { readFileSync } from 'node:fs'`)
- **非同期**: async/await を使用。Promiseコンストラクタは原則使わない。
- **コメント**: JSDocは公開APIのみ。実装コメントは「なぜ」を書く（「何を」は書かない）。

## テスト規約

- テストファイルは `src/**/__tests__/*.test.ts` に配置
- テストデータは `src/**/__tests__/fixtures/` に配置
- Chrome history DBのテストはモック用SQLiteファイルを使う
- カバレッジ目標: 分岐カバレッジ80%以上

## 設定

- 環境変数は `.env` で管理（`.env.example` をテンプレートとして提供）
- `CHROME_HISTORY_DB_PATH`: Chrome history DBファイルのパス（必須）
- `OBSIDIAN_VAULT_PATH`: Obsidian vault のルートパス（必須）
- `OBSIDIAN_DAILY_NOTE_DIR`: Daily Note のサブディレクトリ（デフォルト: `Daily Notes`）
- CLI引数で `--vault-path` を指定した場合は .env より優先

## 開発フェーズ

- **Phase 1**: Importer + Analyzer (ルールベース分類) + Obsidian出力
- **Phase 2**: 分類ルールの拡充（Claude Codeで未分類ドメインを分析し category-rules.json を育てる）
- **Phase 3**: Web Dashboard

## 詳細設計ドキュメント

実装時は以下の docs/ を参照すること:
- `docs/architecture.md` - パイプライン全体設計・データフロー
- `docs/chrome-history-db.md` - Chrome SQLite DBのスキーマ詳細
- `docs/obsidian-integration.md` - Daily Note出力フォーマット仕様
- `docs/category-rules.md` - ドメイン→カテゴリの分類ルール定義