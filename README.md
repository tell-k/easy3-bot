# easy-soumu-bot

RedmineのWiki・チケットを情報ソースとした総務問い合わせBot。
Slackでメンション（`@easy3`）して質問すると、関連ドキュメントをベクトル検索し、Geminiで回答を生成して返す。

## 構成

```
Slack @easy3 → GAS (doPost) → Gemini Embedding → Firestore KNN検索
→ 関連ドキュメント取得 → Gemini Flash 回答生成 → Slackに投稿
```

| コンポーネント | 技術 |
|--------------|------|
| ホスティング | Google Apps Script |
| ベクトルDB | Firestore（ネイティブベクトル検索） |
| Embedding | Gemini text-embedding-004（768次元） |
| 回答生成 | Gemini 2.0 Flash |
| Slack連携 | Event Subscriptions + app_mention |
| ローカル開発 | clasp + TypeScript |

## 使い方

Slackで `@easy3` にメンションして質問する。

```
@easy3 有給の申請方法は？
```

Botが「調べています...」と返した後、数秒で回答に置き換わる。
回答には参照元ドキュメント（Wiki/チケット）へのリンクが付く。

### 質問の例

```
@easy3 経費精算の手順を教えて
@easy3 育児休暇の申請に必要な書類は？
@easy3 通勤手当の変更届はどこに出す？
@easy3 社員証を紛失した場合の対応は？
```

### スレッド内での質問

スレッド内でメンションすると、同じスレッドに回答が返る。

## データソース

- **Redmine Wiki**: 約100ページ（「総務部」プロジェクト）
- **Redmine チケット**: 4735件（トラッカー: 手続き、申請）
- **添付ファイル**: 画像/PDF → Gemini抽出、Excel → SpreadsheetApp変換、Word → Docs変換

## カスタマイズ

`src/config/constants.ts` で対象データのスコープを変更できる。

| 定数 | 説明 | デフォルト |
|------|------|-----------|
| `REDMINE_PROJECTS` | 対象Redmineプロジェクトの識別子 | `["bp-somu"]` |
| `REDMINE_TRACKERS` | 対象トラッカーID（空配列で全トラッカー） | `[]` |
| `BATCH_SIZE` | バッチ処理の1回あたりの件数 | `100` |
| `CHUNK_MAX_LENGTH` | チャンク分割の最大文字数 | `1000` |
| `SEARCH_TOP_K` | ベクトル検索の取得件数 | `10` |

> `REDMINE_TRACKERS` を指定する場合はトラッカーの**数値ID**を文字列で指定する（例: `["3", "5"]`）。
> トラッカーIDは `https://your-redmine/trackers.json` で確認できる。

## プロジェクト構成

```
src/
├── main.ts                  # エントリポイント（doPost, トリガー設定）
├── config/
│   ├── settings.ts          # スクリプトプロパティ取得
│   └── constants.ts         # 定数
├── slack/
│   ├── handler.ts           # メンション処理、Slack API呼び出し
│   └── formatter.ts         # Block Kit メッセージ整形
├── gemini/
│   ├── embedding.ts         # text-embedding-004
│   ├── generation.ts        # Gemini Flash 回答生成
│   └── extraction.ts        # 画像/PDF/Excel/Word → テキスト抽出
├── firestore/
│   ├── client.ts            # Firestore REST API + ベクトル検索
│   └── types.ts             # 型定義
├── redmine/
│   ├── client.ts            # Redmine REST API
│   ├── wiki.ts              # Wiki取得
│   ├── tickets.ts           # チケット取得
│   └── attachments.ts       # 添付ファイルDL + テキスト抽出
└── batch/
    ├── chunker.ts           # テキスト分割
    └── indexer.ts           # バッチインデクサー（チェーン実行対応）
```

## 開発

### 前提条件

- Node.js 18+
- Google アカウント
- Slack ワークスペースの管理者権限

### セットアップ

```bash
npm install
```

### コマンド

```bash
npm run push       # GASにデプロイ
npm run pull       # GASからソース取得
npm run open       # GASエディタを開く
npm run lint       # ESLint実行
npm run format     # Prettier実行
npm run typecheck  # TypeScript型チェック
npm run test       # テスト実行
npm run test:watch # テスト（ウォッチモード）
```

### 初回デプロイ

詳細な手順は [SETUP.md](SETUP.md) を参照。

### 定期バッチ

毎日 AM 3:00 に Redmine の更新分を自動同期する（`setupDailyTrigger()` で設定）。
GAS の6分制限対応として、100件ずつ処理し次のトリガーを自動登録するチェーン実行方式を採用。

### デバッグ

GAS エディタで以下の関数を手動実行:

- `checkIndexStatus()` — Firestoreのドキュメント数、バッチ進捗を確認
- `runFullIndex()` — 全データの再インデックス
- `indexWikiPages()` — Wikiのみ再インデックス
- `indexTicketsBatch()` — チケットのバッチ再開
