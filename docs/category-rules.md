# カテゴリ分類ルール

## 概要

Phase 1 ではドメインベースのルールマッチングでカテゴリを判定する。
Phase 2 では `cha analyze` で未分類(other)が多いドメインを洗い出し、Claude Code に分類ルールの追加を依頼してルールを拡充する。

## カテゴリ一覧

| カテゴリID | 表示名 | 説明 |
|-----------|--------|------|
| `dev` | 開発・技術 | プログラミング、技術ブログ、ドキュメント |
| `entertainment` | エンタメ | 動画、マンガ、映画、音楽 |
| `news` | ニュース | 報道、時事 |
| `social` | SNS | ソーシャルメディア、チャット |
| `productivity` | 仕事・生産性 | メール、カレンダー、ドキュメント作成 |
| `shopping` | ショッピング | EC、比較サイト |
| `finance` | 金融・マネー | 銀行、証券、保険、家計 |
| `learning` | 学習 | オンライン講座、辞書、百科事典 |
| `search` | 検索 | 検索エンジンの結果ページ |
| `other` | その他 | 上記に該当しないもの |

## ドメインマッピング定義

マッピングは以下の優先順位で判定する:

1. **完全一致**: `github.com` → `dev`
2. **サフィックス一致**: `*.google.com` → 対応カテゴリ
3. **パスルール**: `youtube.com` + path含む `/watch` → `entertainment`
4. **デフォルト**: マッチしない → `other`

### dev (開発・技術)

```json
{
  "domains": [
    "github.com",
    "gitlab.com",
    "bitbucket.org",
    "stackoverflow.com",
    "stackexchange.com",
    "developer.mozilla.org",
    "docs.microsoft.com",
    "learn.microsoft.com",
    "npmjs.com",
    "crates.io",
    "pkg.go.dev",
    "pypi.org",
    "zenn.dev",
    "qiita.com",
    "dev.to",
    "medium.com",
    "hackernews.com",
    "news.ycombinator.com",
    "vercel.com",
    "netlify.com",
    "cloudflare.com",
    "aws.amazon.com",
    "console.cloud.google.com",
    "portal.azure.com",
    "docs.anthropic.com",
    "platform.openai.com"
  ],
  "suffixes": [
    ".readthedocs.io",
    ".github.io"
  ]
}
```

### entertainment (エンタメ)

```json
{
  "domains": [
    "youtube.com",
    "netflix.com",
    "primevideo.com",
    "disneyplus.com",
    "hulu.jp",
    "abema.tv",
    "tver.jp",
    "nicovideo.jp",
    "twitch.tv",
    "crunchyroll.com",
    "mangaplus.shueisha.co.jp",
    "comic-walker.com",
    "bookwalker.jp",
    "spotify.com",
    "music.apple.com",
    "letterboxd.com",
    "imdb.com"
  ]
}
```

### news (ニュース)

```json
{
  "domains": [
    "nhk.or.jp",
    "asahi.com",
    "mainichi.jp",
    "yomiuri.co.jp",
    "nikkei.com",
    "reuters.com",
    "bbc.com",
    "bbc.co.uk",
    "cnn.com",
    "theguardian.com",
    "techcrunch.com",
    "theverge.com",
    "arstechnica.com",
    "wired.com",
    "gigazine.net",
    "itmedia.co.jp",
    "gizmodo.jp"
  ]
}
```

### social (SNS)

```json
{
  "domains": [
    "twitter.com",
    "x.com",
    "facebook.com",
    "instagram.com",
    "threads.net",
    "bsky.app",
    "mastodon.social",
    "reddit.com",
    "discord.com",
    "line.me",
    "linkedin.com"
  ]
}
```

### productivity (仕事・生産性)

```json
{
  "domains": [
    "mail.google.com",
    "calendar.google.com",
    "docs.google.com",
    "sheets.google.com",
    "slides.google.com",
    "drive.google.com",
    "notion.so",
    "obsidian.md",
    "slack.com",
    "teams.microsoft.com",
    "outlook.live.com",
    "outlook.office.com",
    "trello.com",
    "asana.com",
    "figma.com",
    "miro.com",
    "zoom.us"
  ]
}
```

### shopping (ショッピング)

```json
{
  "domains": [
    "amazon.co.jp",
    "amazon.com",
    "rakuten.co.jp",
    "shopping.yahoo.co.jp",
    "mercari.com",
    "kakaku.com",
    "yodobashi.com"
  ]
}
```

### finance (金融・マネー)

```json
{
  "domains": [
    "sbisec.co.jp",
    "rakuten-sec.co.jp",
    "moneyforward.com",
    "zaim.net",
    "yahoo.co.jp/finance",
    "kabutan.jp",
    "minkabu.jp",
    "investing.com"
  ]
}
```

### learning (学習)

```json
{
  "domains": [
    "udemy.com",
    "coursera.org",
    "wikipedia.org",
    "en.wikipedia.org",
    "ja.wikipedia.org",
    "khan academy.org",
    "duolingo.com",
    "deepl.com",
    "translate.google.com"
  ]
}
```

### search (検索)

```json
{
  "domains": [
    "google.com/search",
    "google.co.jp/search",
    "bing.com/search",
    "search.yahoo.co.jp",
    "duckduckgo.com"
  ],
  "pathPatterns": [
    { "domain": "google.com", "pathPrefix": "/search" },
    { "domain": "google.co.jp", "pathPrefix": "/search" }
  ]
}
```

## 分類ルールの実装方針

```typescript
interface CategoryRule {
  id: string;
  displayName: string;
  domains: string[];           // 完全一致ドメイン
  suffixes?: string[];         // サフィックスマッチ (*.github.io)
  pathPatterns?: {             // ドメイン+パスの組み合わせ
    domain: string;
    pathPrefix: string;
  }[];
}
```

- ルール定義は JSON ファイル (`src/analyzer/category-rules.json`) として管理
- このドキュメントはルールの設計意図の説明用。実装はJSONファイルを正とする
- ユーザーがカスタムルールを追加できるよう、`~/.cha/custom-rules.json` も読み込む（Phase 1の後半）

## Phase 2 での拡張

`cha analyze` の出力から `other` カテゴリの割合が高いドメインを特定し、Claude Code に以下のように依頼してルールを育てる:

```
「cha analyze --days 30 の結果で other に分類されたドメイン上位20件がこれです。
適切なカテゴリに振り分けて category-rules.json に追加して。」
```

この運用により、使い込むほど分類精度が上がり、APIコストは一切かからない。