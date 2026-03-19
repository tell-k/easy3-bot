/**
 * easy-soumu-bot メインエントリポイント
 *
 * Slack メンション @easy3 でリクエストを受け取り、
 * Firestore ベクトル検索 + Gemini で回答を生成して返す
 */

import {
  checkIndexStatus,
  cleanupTriggers,
  indexTicketsBatch,
  indexWikiPages,
  runDailySync,
  runFullIndex,
} from "./batch/indexer";
import { getProperty } from "./config/settings";
import { indexAllNews, notifyAndIndexNews, notifyAndIndexNewsIfWorkday } from "./notify/news";
import { processAndReply } from "./slack/handler";

declare const global: {
  [key: string]: (...args: any[]) => any;
};

/**
 * Slack Event Subscriptions の POST リクエストハンドラー
 * 3秒以内に200を返す必要があるため、処理は非同期トリガーで実行する
 */
export function doPost(e: GoogleAppsScript.Events.DoPost): GoogleAppsScript.Content.TextOutput {
  // トークン認証（GASではリクエストヘッダーが取得できないためクエリパラメータで検証）
  const token = e.parameter.token;
  const expectedToken = getProperty("API_TOKEN");
  if (token !== expectedToken) {
    return ContentService.createTextOutput("Unauthorized");
  }

  const body = JSON.parse(e.postData.contents);

  // Event Subscriptions の URL検証（初回のみ）
  if (body.type === "url_verification") {
    return ContentService.createTextOutput(body.challenge);
  }

  // イベントコールバック
  if (body.type === "event_callback" && body.event) {
    const event = body.event;

    // リトライ対策（同じイベントを重複処理しない）
    const eventId = body.event_id;
    const cache = CacheService.getScriptCache();
    if (cache.get(eventId)) {
      return ContentService.createTextOutput("");
    }
    cache.put(eventId, "1", 600);

    // メンションイベント
    if (event.type === "app_mention") {
      const question = event.text.replace(/<@[A-Z0-9]+>/g, "").trim();
      const channel = event.channel;
      const threadTs = event.thread_ts || event.ts;

      if (question) {
        // PropertiesServiceにリクエストを保存し、即時トリガーで非同期処理
        const requestData = JSON.stringify({ question, channel, threadTs });
        PropertiesService.getScriptProperties().setProperty("PENDING_REQUEST", requestData);
        ScriptApp.newTrigger("processPendingRequest").timeBased().after(1).create();
      }
    }
  }

  // 即座に200 OKを返す（3秒制限対策）
  return ContentService.createTextOutput("");
}

/**
 * 非同期トリガーから呼ばれる処理
 */
export function processPendingRequest(): void {
  // トリガーを掃除
  cleanupTriggers("processPendingRequest");

  const props = PropertiesService.getScriptProperties();
  const requestJson = props.getProperty("PENDING_REQUEST");
  if (!requestJson) return;

  props.deleteProperty("PENDING_REQUEST");

  const { question, channel, threadTs } = JSON.parse(requestJson);
  processAndReply(question, channel, threadTs);
}

/**
 * 定期実行トリガーのセットアップ
 * GASエディタから手動で1回実行する
 */
export function setupDailyTrigger(): void {
  cleanupTriggers("runDailySync");
  cleanupTriggers("notifyAndIndexNewsIfWorkday");

  // 毎日AM3:00 データ同期
  ScriptApp.newTrigger("runDailySync").timeBased().everyDays(1).atHour(3).create();

  // 毎週月曜AM9:00 ニュース通知（祝日は関数内でスキップ）
  ScriptApp.newTrigger("notifyAndIndexNewsIfWorkday")
    .timeBased()
    .everyWeeks(1)
    .onWeekDay(ScriptApp.WeekDay.MONDAY)
    .atHour(9)
    .create();

  Logger.log("トリガーを設定しました（同期: 毎日3:00、ニュース通知: 毎週月曜9:00）");
}

// GASがトップレベル関数として認識するためにglobalに登録
global.doPost = doPost;
global.processPendingRequest = processPendingRequest;
global.setupDailyTrigger = setupDailyTrigger;
global.runFullIndex = runFullIndex;
global.runDailySync = runDailySync;
global.indexWikiPages = indexWikiPages;
global.indexTicketsBatch = indexTicketsBatch;
global.indexAllNews = indexAllNews;
global.notifyAndIndexNewsIfWorkday = notifyAndIndexNewsIfWorkday;
global.notifyAndIndexNews = notifyAndIndexNews;
global.checkIndexStatus = checkIndexStatus;
