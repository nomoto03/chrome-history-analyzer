# Obsidian Daily Note 出力仕様

## 出力先の決定

1. `.env` の `OBSIDIAN_VAULT_PATH` と `OBSIDIAN_DAILY_NOTE_DIR` からDaily Noteディレクトリを特定
2. CLI引数 `--vault-path` が指定されていれば `.env` より優先
3. Daily Note のファイル名は `YYYY-MM-DD.md` 形式（Obsidianのデフォルトに合わせる）

```
{OBSIDIAN_VAULT_PATH}/
  {OBSIDIAN_DAILY_NOTE_DIR}/     # デフォルト: "Daily Notes"
    2025-05-28.md
    2025-05-29.md
    ...
```

## 追記ルール

- ファイルが存在する場合: ファイル末尾に追記（`## Browsing History` セクションとして）
- 既に `## Browsing History` セクションがある場合: そのセクションを置換（二重追記を防止）
- ファイルが存在しない場合: 新規作成（フロントマターは付けない。ユーザーのテンプレートを壊さないため）

### セクション検出の正規表現

```typescript
const SECTION_PATTERN = /^## Browsing History\n[\s\S]*?(?=^## |\Z)/m;
```

## 出力フォーマット

### 日次サマリー

```markdown
## Browsing History

> 📊 2025-05-28 の閲覧サマリー（直近7日間分析）

### カテゴリ別

| カテゴリ | 閲覧数 | 時間 | 割合 |
|---------|--------|------|------|
| 開発・技術 | 45 | 2h 30m | 38% |
| エンタメ | 28 | 1h 15m | 19% |
| ニュース | 15 | 40m | 10% |
| SNS | 12 | 35m | 9% |
| その他 | 20 | 1h 00m | 24% |

### よく見たサイト（上位5件）

1. **github.com** - 23回 (1h 20m) [開発・技術]
2. **stackoverflow.com** - 12回 (45m) [開発・技術]
3. **youtube.com** - 10回 (40m) [エンタメ]
4. **twitter.com** - 8回 (25m) [SNS]
5. **zenn.dev** - 7回 (20m) [開発・技術]

### 時間帯別アクティビティ

```
06-09: ██░░░░░░░░ 12件
09-12: ████████░░ 42件
12-15: ██████░░░░ 30件
15-18: █████████░ 48件
18-21: ███████░░░ 35件
21-24: ████░░░░░░ 18件
```
```

### メモ追記 (cha memo)

`cha list` で一覧を確認した後、`cha memo` で番号を指定してDaily Noteにメモを追記する。
URL直接指定 (`cha memo --url "..."`) でも追記可能。

出力フォーマット:
```markdown
### メモ

- [Vitest - Next Generation Testing Framework](https://vitest.dev/guide/) - テスト設計の参考
- [TypeScript 5.8 リリースノート](https://devblogs.microsoft.com/typescript/...) - 今作ってるツールの参考
- [better-sqlite3 API Documentation](https://github.com/WiseLibs/better-sqlite3/...) - 今作ってるツールの参考
- [日銀、金融政策の現状維持を決定](https://nikkei.com/article/...)
```

追記ルール:
- `### メモ` セクションが既にある場合: セクション末尾にリスト項目を追加
- `### メモ` セクションがない場合: `## Browsing History` セクション内（またはファイル末尾）に新規作成
- コメントがない場合はタイトルとURLのみ出力（末尾の ` - コメント` を省略）
- 同じURLが既に存在する場合は追加しない（重複防止）

### メモセクション検出

```typescript
const MEMO_SECTION_PATTERN = /^### メモ\n([\s\S]*?)(?=^###? |\Z)/m;
```

## 時間フォーマット

- 60分未満: `{m}m` (例: `35m`)
- 60分以上: `{h}h {m}m` (例: `2h 30m`)
- 0分: `-`

```typescript
function formatDuration(seconds: number): string {
  if (seconds < 60) return '-';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes > 0 ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
}
```

## Markdown生成の注意点

- テーブルの数値は右寄せしない（Obsidianの互換性のため、単純な `|` 区切りで出力）
- リンクURLに特殊文字が含まれる場合はエンコードしない（Obsidianが自動処理する）
- ファイル書き込みはUTF-8、改行は LF（`\n`）
- 末尾は必ず改行で終わる
