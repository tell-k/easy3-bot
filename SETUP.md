# easy3-bot セットアップ手順

## 前提条件

- Node.js がインストール済み
- Google アカウント（GAS / GCP 用）
- Slack ワークスペースの管理者権限
- Redmine API アクセス権
- `gcloud` CLI がインストール済み（Firestore インデックス作成に使用）

---

## 1. GAS プロジェクト作成

### 1-1. clasp にログイン

```bash
npx clasp login
```

ブラウザが開くので Google アカウントで認証する。

### 1-2. GAS プロジェクトを作成

```bash
npx clasp create --title "easy3-bot" --type webapp --rootDir dist
```

プロジェクトルートに `.clasp.json` が作成され、`scriptId` が自動設定される。

### 1-3. GAS にプッシュ

```bash
npm run push
```

> **補足**: `clasp push` 実行時に「Apps Script API が無効」と出た場合は https://script.google.com/home/usersettings で API を有効化する。

---

## 2. GCP プロジェクト作成 & Firestore 設定

### 2-1. GCP プロジェクトを作成（既存があればスキップ）

```bash
gcloud projects create easy3-bot --name="easy3-bot"
gcloud config set project easy3-bot
```

### 2-2. Firestore を有効化

```bash
gcloud firestore databases create --location=asia-northeast1
```

### 2-3. ベクトルインデックスを作成

```bash
gcloud firestore indexes composite create \
  --collection-group=soumu_documents \
  --field-config=field-path=embedding,vector-config='{"dimension":768,"flat":{}}' \
  --database="(default)"
```

> インデックス作成には数分かかる。`gcloud firestore indexes composite list` で状態を確認できる。
>
> **`vector-config` が認識されないエラーが出る場合**: `gcloud` のバージョンが古い。`gcloud components update` で更新してから再実行する。
> 更新できない場合は REST API で直接作成する:
> ```bash
> curl -X POST \
>   "https://firestore.googleapis.com/v1/projects/YOUR_PROJECT_ID/databases/(default)/collectionGroups/soumu_documents/indexes" \
>   -H "Authorization: Bearer $(gcloud auth print-access-token)" \
>   -H "Content-Type: application/json" \
>   -d '{
>     "queryScope": "COLLECTION",
>     "fields": [
>       {
>         "fieldPath": "embedding",
>         "vectorConfig": {
>           "dimension": 768,
>           "flat": {}
>         }
>       }
>     ]
>   }'
> ```

### 2-4. OAuth 同意画面を設定

GAS と GCP を紐付ける前に、OAuth 同意画面の設定が必要。

1. https://console.cloud.google.com/apis/credentials/consent にアクセス（対象の GCP プロジェクトを選択）
2. **「外部」** を選択 → **「作成」**
3. 必須項目を入力:
   - **アプリ名**: `easy3-bot`
   - **ユーザーサポートメール**: 自分のメールアドレス
   - **デベロッパーの連絡先メールアドレス**: 自分のメールアドレス
4. **「保存して次へ」** を繰り返して完了

### 2-5. GAS プロジェクトと GCP プロジェクトを紐付ける

1. https://script.google.com で作成した GAS プロジェクトを開く
2. 左メニュー **「プロジェクトの設定」**
3. **「Google Cloud Platform（GCP）プロジェクト」** セクション
4. **「プロジェクトを変更」** → GCP プロジェクト番号を入力

> GCP プロジェクト番号は `gcloud projects describe easy3-bot --format="value(projectNumber)"` で確認できる。

---

## 3. Gemini API キー取得

1. https://aistudio.google.com/apikey にアクセス
2. **「API キーを作成」**
3. 上記で作成した GCP プロジェクトを選択
4. 生成された API キーをコピー

---

## 4. スクリプトプロパティを設定

1. GAS エディタを開く（`npx clasp open`）
2. 左メニュー **「プロジェクトの設定」**
3. **「スクリプト プロパティ」** セクションで以下を追加:

| プロパティ | 値 | 取得方法 |
|-----------|-----|---------|
| `REDMINE_URL` | `https://redmine.example.com` | Redmine のベース URL |
| `REDMINE_API_KEY` | `xxxxxxxxxxxxxxxx` | Redmine → 個人設定 → API アクセスキー |
| `GEMINI_API_KEY` | `AIzaSy...` | 手順3で取得 |
| `GCP_PROJECT_ID` | `easy3-bot` | GCP プロジェクト ID |
| `SLACK_BOT_TOKEN` | `xoxb-...` | 手順5-3で取得 |
| `SLACK_SIGNING_SECRET` | `xxxxxxxx` | 手順5-4で取得 |
| `API_TOKEN` | 任意の文字列 | `openssl rand -hex 32` 等で生成 |

> **`SLACK_BOT_TOKEN` と `SLACK_SIGNING_SECRET` は手順5完了後に設定する。**
> **`API_TOKEN`** は Slack App の Request URL に `?token=xxx` として付与する（GASではリクエストヘッダーが取得できないため、クエリパラメータで認証する）。

---

## 5. Slack App 作成

### 5-1. Slack App を作成

1. https://api.slack.com/apps にアクセス
2. **「Create New App」** → **「From scratch」**
3. App Name: `easy3`
4. Workspace: 対象のワークスペースを選択
5. **「Create App」**

### 5-2. Bot Token Scopes を設定

1. 左メニュー → **「OAuth & Permissions」**
2. **「Bot Token Scopes」** セクションで以下を追加:
   - `app_mentions:read` — メンションの読み取り
   - `chat:write` — メッセージの送信

### 5-3. ワークスペースにインストール & トークン取得

1. 左メニュー → **「Install App」**
2. **「Install to Workspace」** → 権限を許可
3. 表示される **Bot User OAuth Token**（`xoxb-...`）をコピー
4. → GAS スクリプトプロパティの `SLACK_BOT_TOKEN` に設定

### 5-4. Signing Secret を取得

1. 左メニュー → **「Basic Information」**
2. **「App Credentials」** セクション
3. **Signing Secret** の **「Show」** をクリックしてコピー
4. → GAS スクリプトプロパティの `SLACK_SIGNING_SECRET` に設定

### 5-5. GAS を Web アプリとしてデプロイ

1. GAS エディタ（`npx clasp open`）
2. **「デプロイ」** → **「新しいデプロイ」**
3. 種類: **ウェブアプリ**
4. 説明: `easy3 初回デプロイ`
5. 実行するユーザー: **自分**
6. アクセスできるユーザー: **全員**
7. **「デプロイ」**
8. 表示される **ウェブアプリ URL** をコピー

https://script.google.com/macros/s/AKfycbxMQ2AU_jo3RtUbJxXVGZelDDJOToWwNyjhWyuv9r3ERI6ZjDWB6PeFwCys1L1ECWG1tg/exec

```
https://script.google.com/macros/s/AKfycbx.../exec
```

### 5-6. Event Subscriptions を設定

1. Slack App 設定画面 → 左メニュー → **「Event Subscriptions」**
2. **Enable Events** を **ON**
3. **Request URL** に GAS の Web アプリ URL に **`?token=`** を付けたものを貼り付ける
   ```
   https://script.google.com/macros/s/AKfycbx.../exec?token=YOUR_API_TOKEN
   ```
   - `YOUR_API_TOKEN` はスクリプトプロパティ `API_TOKEN` に設定した値と同じもの
   - Slack が URL に検証リクエストを送る → `doPost` の `url_verification` が処理 → **Verified** と表示される
4. **「Subscribe to bot events」** で **「Add Bot User Event」**
   - `app_mention` を追加
5. **「Save Changes」**

### 5-7. App Home を設定（任意）

1. 左メニュー → **「App Home」**
2. **Display Name**: `easy3`
3. **Default username**: `easy3`

---

## 6. 初回データ取り込み

### 6-1. 動作確認（少量テスト）

まず GAS エディタで以下を手動実行して、各 API 接続を確認する:

```
関数を選択: checkIndexStatus → 実行
```

エラーがなければ API 接続は OK。

### 6-2. 全データインデックス

```
関数を選択: runFullIndex → 実行
```

- Wiki 100ページ + チケット 4735件のインデックスが開始される
- GAS の6分制限により、自動的にチェーン実行される（100件ずつ処理 → 1分後に次のバッチ）
- 全件完了まで **約1〜2時間** かかる見込み
- 進捗確認: `checkIndexStatus` を手動実行してログを確認

### 6-3. 日次同期トリガーを設定

```
関数を選択: setupDailyTrigger → 実行
```

毎日 AM 3:00 に Redmine の更新分を自動同期する。

---

## 7. 動作確認

Slack で以下のようにメンションして確認:

```
@easy3 有給の申請方法は？
```

期待される動作:
1. `「有給の申請方法は？」を調べています...` と表示される
2. 数秒後に回答に置き換わる（参照元のリンク付き）

---

## トラブルシューティング

### Slack からの応答がない

- GAS エディタ → **「実行数」** でエラーログを確認
- Event Subscriptions の Request URL が正しいか確認
- `SLACK_BOT_TOKEN` が設定されているか確認

### Firestore ベクトル検索でエラー

- ベクトルインデックスが作成済みか確認:
  ```bash
  gcloud firestore indexes composite list
  ```
- GAS プロジェクトと GCP プロジェクトが紐付いているか確認

### バッチが途中で止まる

- `checkIndexStatus` を実行して現在のオフセットを確認
- `indexTicketsBatch` を手動実行して再開
- Gemini API のレート制限に引っかかっている場合は時間をおいて再実行

### デプロイ更新後に Slack が動かない

- GAS のデプロイは更新するたびに **新しいデプロイを作成** する必要がある
- 既存のデプロイを **「デプロイを管理」→「編集」→ バージョンを「新しいバージョン」に変更** で更新可能
- Slack App の Request URL は変わらない（同一デプロイ URL を使い続ける場合）
