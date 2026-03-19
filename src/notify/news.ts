import { chunkText } from "../batch/chunker";
import { cleanRst } from "../batch/rst_cleaner";
import { BATCH_SIZE, REDMINE_PROJECTS } from "../config/constants";
import { getRedmineUrl } from "../config/settings";
import { upsertDocument } from "../firestore/client";
import { generateEmbedding } from "../gemini/embedding";
import { getNews, getNewsSince } from "../redmine/news";
import { postToChannel } from "../slack/handler";

/**
 * 新規ニュースをSlackに通知し、Firestoreにもインデックスする
 */

const JAPAN_HOLIDAY_CALENDAR_ID = "ja.japanese#holiday@group.v.calendar.google.com";

/**
 * 指定日が日本の祝日かどうかを判定する
 */
export function isJapaneseHoliday(date: Date): boolean {
  const startOfDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const endOfDay = new Date(startOfDay.getTime() + 86400000);
  const calendar = CalendarApp.getCalendarById(JAPAN_HOLIDAY_CALENDAR_ID);
  const events = calendar.getEvents(startOfDay, endOfDay);
  return events.length > 0;
}

/**
 * トリガーから呼ばれるラッパー: 祝日ならスキップ
 */
export function notifyAndIndexNewsIfWorkday(): void {
  const today = new Date();
  if (isJapaneseHoliday(today)) {
    Logger.log(`${today.toISOString().split("T")[0]} は祝日のためスキップ`);
    return;
  }
  notifyAndIndexNews();
}

/**
 * 新規ニュースをチェックしてSlack通知 + Firestoreインデックス
 */
export function notifyAndIndexNews(): void {
  const props = PropertiesService.getScriptProperties();
  const lastCheck =
    props.getProperty("NEWS_LAST_CHECK") || new Date(Date.now() - 86400000).toISOString();
  const channel = props.getProperty("NOTIFY_CHANNEL");

  if (!channel) {
    Logger.log("NOTIFY_CHANNEL が設定されていません");
    return;
  }

  const newNews = getNewsSince(lastCheck);

  if (newNews.length === 0) {
    Logger.log("新規ニュースなし");
    props.setProperty("NEWS_LAST_CHECK", new Date().toISOString());
    return;
  }

  // Firestoreにインデックス
  for (const news of newNews) {
    indexSingleNews(news);
  }

  // Slackに通知
  const redmineUrl = getRedmineUrl();
  const lines = newNews.map((n: any) => {
    const url = `${redmineUrl}/news/${n.id}`;
    return `• <${url}|${n.title}> (${n.created_on.split("T")[0]})`;
  });

  const message = `*総務部からのお知らせ*\n\n${lines.join("\n")}`;
  postToChannel(channel, message);

  props.setProperty("NEWS_LAST_CHECK", new Date().toISOString());
  Logger.log(`ニュース通知完了: ${newNews.length}件`);
}

/**
 * 単一のニュースをFirestoreにインデックスする
 */
export function indexSingleNews(news: any): void {
  const redmineUrl = getRedmineUrl();
  const url = `${redmineUrl}/news/${news.id}`;
  const rawText = `${news.title}\n\n${news.summary || ""}\n\n${news.description || ""}`;
  const chunks = chunkText(cleanRst(rawText));

  for (let i = 0; i < chunks.length; i++) {
    const embedding = generateEmbedding(chunks[i]);
    const docId = `news_${news.id}_${i}`;
    upsertDocument(docId, {
      source_type: "news",
      source_id: String(news.id),
      title: news.title,
      content: chunks[i],
      chunk_index: i,
      embedding: embedding,
      url: url,
      updated_at: news.created_on,
    });
  }

  Logger.log(`ニュース: ${news.title} (${chunks.length} chunks)`);
}

/**
 * 全ニュースをFirestoreにインデックスする（初回用）
 */
export function indexAllNews(): void {
  for (const project of REDMINE_PROJECTS) {
    try {
      let offset = 0;

      while (true) {
        const result = getNews(project, offset, BATCH_SIZE);
        for (const news of result.news) {
          try {
            indexSingleNews(news);
          } catch (e) {
            Logger.log(`ニュース エラー [${project}]: ${news.id} - ${e}`);
          }
        }

        if (offset + BATCH_SIZE >= result.totalCount) break;
        offset += BATCH_SIZE;
      }
    } catch (e) {
      Logger.log(`ニュース取得スキップ [${project}]: ${e}`);
    }
  }

  Logger.log("ニュース全件インデックス完了");
}
