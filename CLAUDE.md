# easy-soumu-bot

## 概要
RedmineのWiki・チケットを情報ソースとした総務問い合わせBot。Slackでメンション(`@easy3`)して質問すると、Firestore ベクトル検索 + Gemini で回答を生成して返す。

## 技術構成
- **ホスティング**: Google Apps Script（サーバーレス、無料）
- **ベクトルDB**: Firestore（ネイティブベクトル検索 KNN）
- **Embedding**: Gemini text-embedding-004（768次元、無料枠）
- **回答生成**: Gemini 2.0 Flash（無料枠）
- **Slack連携**: Event Subscriptions + app_mention（メンション方式）
- **ローカル開発**: clasp

## データソース
- Redmine Wiki: 約100ページ（「総務部」プロジェクト）
- Redmine チケット: 4735件（トラッカー: 手続き、申請）
- Redmine ニュース: 総務部プロジェクトのニュース（RAGソース + Slack通知）
- 添付ファイル: 画像/PDF → Gemini抽出、Excel → SpreadsheetApp変換、Word → Docs変換

## 設計判断の経緯
- **Why GAS**: ホスティング不要・無料を重視した結果
- **Why Firestore**: Google製品で統一したい（セキュリティ面）。4735件のembeddingをスプレッドシートで扱うと遅い
- **Why not Vertex AI Vector Search**: 4735件にはオーバースペック、最低月$70〜
- **Why not Pinecone等の外部SaaS**: Google製品に統一したい
- **Why メンション方式**: チャンネルで他の人も質問・回答を見れるので総務bot向き。Slash Commandだと本人にしか見えない
- **バッチ処理**: GAS 6分制限のためチェーン実行方式（100件ずつ→次のトリガー自動登録）

## フロー
```
[問い合わせ]
Slack @easy3 → GAS doPost → Gemini Embedding → Firestore KNN検索
→ 関連ドキュメント取得 → Gemini Flash 回答生成 → Slackに投稿

[定期バッチ（毎日3:00）]
Redmine API → Wiki/チケット/ニュース/添付取得 → テキスト抽出・チャンク分割
→ Gemini Embedding → Firestore に保存

[ニュース通知（毎日9:00）]
Redmine API → 前回チェック以降の新規ニュース取得
→ Firestore にインデックス + Slack チャンネルに通知
```

## スクリプトプロパティ（GASに設定が必要）
- `REDMINE_URL` - RedmineのベースURL
- `REDMINE_API_KEY` - Redmine APIキー
- `GEMINI_API_KEY` - Gemini APIキー（Google AI Studioで取得）
- `GCP_PROJECT_ID` - GCPプロジェクトID（Firestore用）
- `SLACK_BOT_TOKEN` - Slack Bot User OAuth Token（`xoxb-...`）
- `SLACK_SIGNING_SECRET` - Slack App Signing Secret
- `API_TOKEN` - doPost認証用トークン（任意の文字列を生成して設定。Slack Request URLに `?token=xxx` として付与）
- `NOTIFY_CHANNEL` - ニュース通知先のSlackチャンネルID

## セットアップ手順
1. GASプロジェクト作成 → `.clasp.json` の `scriptId` を更新
2. GCPプロジェクト作成 → Firestore有効化 + ベクトルインデックス作成
3. Gemini APIキー取得（Google AI Studio）
4. スクリプトプロパティを設定
5. `clasp push` でデプロイ
6. Slack App作成 → OAuth & Permissionsで `app_mentions:read`, `chat:write` 追加 → Event Subscriptionsで `app_mention` 登録 → Request URLにGAS WebアプリURL設定
   - Firestoreベクトルインデックス作成コマンド:
     ```
     gcloud firestore indexes composite create \
       --collection-group=soumu_documents \
       --field-config=field-path=embedding,vector-config='{"dimension":768,"flat":{}}' \
       --database="(default)"
     ```
7. `runFullIndex()` を手動実行（初回データ取り込み）
8. `setupDailyTrigger()` を手動実行（日次同期設定）
