# Chrome History DB スキーマ

## ファイルの場所

OSごとのデフォルトパス（参考情報。本ツールでは .env の `CHROME_HISTORY_DB_PATH` で指定する）:

- **Windows**: `%LOCALAPPDATA%\Google\Chrome\User Data\Default\History`
- **macOS**: `~/Library/Application Support/Google/Chrome/Default/History`
- **Linux**: `~/.config/google-chrome/Default/History`

プロファイルが複数ある場合は `Default` が `Profile 1`, `Profile 2` 等になる。

## 注意事項

- Chrome 起動中はDBがロックされている（WALモード）。直接開くとエラーになる場合がある。
- **対策**: ファイルをtempディレクトリにコピーしてから読み取る。コピーは `History` と `History-journal` の両方が必要。
- タイムスタンプは **Chromium epoch**（1601年1月1日からのマイクロ秒）で格納されている。

## Chromium epoch 変換

```typescript
/**
 * Chromium epoch (1601-01-01からのマイクロ秒) を Date に変換
 * Unix epoch との差分: 11644473600秒
 */
function chromiumTimestampToDate(microseconds: number): Date {
  const CHROMIUM_EPOCH_OFFSET = 11644473600n;
  const unixSeconds = BigInt(microseconds) / 1000000n - CHROMIUM_EPOCH_OFFSET;
  return new Date(Number(unixSeconds) * 1000);
}
```

## 使用するテーブル

### urls テーブル

| カラム | 型 | 説明 |
|---|---|---|
| id | INTEGER | PK |
| url | TEXT | 完全なURL |
| title | TEXT | ページタイトル |
| visit_count | INTEGER | 総訪問回数 |
| typed_count | INTEGER | アドレスバーに直接入力された回数 |
| last_visit_time | INTEGER | 最終訪問時刻 (Chromium epoch, マイクロ秒) |
| hidden | INTEGER | 0=表示, 1=非表示 (リダイレクト先など) |

### visits テーブル

| カラム | 型 | 説明 |
|---|---|---|
| id | INTEGER | PK |
| url | INTEGER | urls.id への FK |
| visit_time | INTEGER | 訪問時刻 (Chromium epoch, マイクロ秒) |
| from_visit | INTEGER | 遷移元の visits.id (直接訪問は0) |
| transition | INTEGER | 遷移タイプ (ビットマスク、下記参照) |
| segment_id | INTEGER | セグメントへのFK |
| visit_duration | INTEGER | 滞在時間 (**マイクロ秒**) |
| incremented_omnibox_typed_count | BOOLEAN | omniboxカウントを増加させたか |
| opener_visit | INTEGER | window.open等で開いた元のvisit |
| originator_cache_guid | TEXT | sync用 |
| originator_visit_id | INTEGER | sync用 |
| originator_from_visit | INTEGER | sync用 |
| originator_opener_visit | INTEGER | sync用 |
| is_known_to_sync | BOOLEAN | sync済みか |
| considerred_for_ntp_most_visited | BOOLEAN | NTPのMost Visited候補か |
| incremented_prefix_search_match_count | BOOLEAN | prefix検索マッチカウント |

### transition ビットマスク

下位8ビットがコアタイプ:

| 値 | 名前 | 説明 |
|---|---|---|
| 0 | LINK | リンクをクリック |
| 1 | TYPED | アドレスバーに入力 |
| 2 | AUTO_BOOKMARK | ブックマークから |
| 3 | AUTO_SUBFRAME | サブフレームの自動読込 |
| 4 | MANUAL_SUBFRAME | ユーザー操作によるサブフレーム |
| 5 | GENERATED | 検索候補等から生成 |
| 6 | AUTO_TOPLEVEL | スタートページ等の自動遷移 |
| 7 | FORM_SUBMIT | フォーム送信 |
| 8 | RELOAD | リロード |
| 9 | KEYWORD | キーワード検索 |
| 10 | KEYWORD_GENERATED | キーワード検索(生成) |

### visit_source テーブル

訪問の発生元を記録するテーブル。visits テーブルとは別テーブルで、LEFT JOIN で結合する。

| カラム | 型 | 説明 |
|---|---|---|
| id | INTEGER | visits.id に対応（FK） |
| source | INTEGER | 訪問の発生元（下記参照） |

**重要**: ローカルで閲覧した訪問（source=1）はこのテーブルに**行が作られない**。
つまり LEFT JOIN して NULL なら「このPCで閲覧」と判断できる。

| 値 | 名前 | 説明 | 表示ラベル |
|---|---|---|---|
| 0 | SYNCED | 他デバイスから同期された訪問 | `sync` |
| 1 | LOCAL | ローカルで閲覧（※実際にはテーブルに格納されない） | `local` |
| 2 | EXTENSION | 拡張機能によって追加 | `ext` |
| 3 | IMPORTED | 他ブラウザからインポート | `import` |

## Import用SQLクエリ

```sql
SELECT
  u.url,
  u.title,
  u.visit_count,
  u.typed_count,
  v.visit_time,
  v.visit_duration,
  v.transition,
  vs.source AS visit_source    -- NULL=local, 0=sync, 2=extension, 3=imported
FROM visits v
JOIN urls u ON v.url = u.id
LEFT JOIN visit_source vs ON v.id = vs.id
WHERE u.hidden = 0
  AND v.visit_time >= ?   -- 開始時刻 (Chromium epoch, マイクロ秒)
  AND v.visit_time < ?    -- 終了時刻 (Chromium epoch, マイクロ秒)
ORDER BY v.visit_time DESC;
```

期間指定のパラメータ変換:
```typescript
function dateToChromiumTimestamp(date: Date): number {
  const CHROMIUM_EPOCH_OFFSET = 11644473600n;
  const unixSeconds = BigInt(Math.floor(date.getTime() / 1000));
  return Number((unixSeconds + CHROMIUM_EPOCH_OFFSET) * 1000000n);
}
```
