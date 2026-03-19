import { SEARCH_TOP_K } from "../config/constants";
import { getProperty } from "../config/settings";
import { vectorSearch } from "../firestore/client";
import { generateEmbedding } from "../gemini/embedding";
import { generateAnswer } from "../gemini/generation";
import { formatAnswerBlocks } from "./formatter";

/**
 * Slack メンション ハンドラー
 * @easy3 <質問> で総務関連の質問に回答する
 */

/**
 * チャンネルにメッセージを投稿する（スレッド対応）
 */
export function postToChannel(channel: string, text: string, threadTs?: string): string {
  const token = getProperty("SLACK_BOT_TOKEN");
  const payload: Record<string, string> = { channel, text };
  if (threadTs) {
    payload.thread_ts = threadTs;
  }

  const response = UrlFetchApp.fetch("https://slack.com/api/chat.postMessage", {
    method: "post",
    headers: { Authorization: `Bearer ${token}` },
    contentType: "application/json",
    payload: JSON.stringify(payload),
  });
  const result = JSON.parse(response.getContentText());
  if (!result.ok) {
    Logger.log(`Slack postMessage error: ${result.error}`);
  }
  return result.ts;
}

/**
 * 投稿済みメッセージを更新する
 */
export function updateMessage(channel: string, ts: string, text: string): void {
  const token = getProperty("SLACK_BOT_TOKEN");
  const response = UrlFetchApp.fetch("https://slack.com/api/chat.update", {
    method: "post",
    headers: { Authorization: `Bearer ${token}` },
    contentType: "application/json",
    payload: JSON.stringify({ channel, ts, text }),
  });
  const result = JSON.parse(response.getContentText());
  if (!result.ok) {
    Logger.log(`Slack chat.update error: ${result.error}`);
  }
}

/**
 * Block Kit形式でメッセージを投稿する（スレッド対応）
 */
export function postBlocksToChannel(
  channel: string,
  blocks: object[],
  text: string,
  threadTs?: string
): string {
  const token = getProperty("SLACK_BOT_TOKEN");
  const payload: Record<string, any> = { channel, blocks, text };
  if (threadTs) {
    payload.thread_ts = threadTs;
  }

  const response = UrlFetchApp.fetch("https://slack.com/api/chat.postMessage", {
    method: "post",
    headers: { Authorization: `Bearer ${token}` },
    contentType: "application/json",
    payload: JSON.stringify(payload),
  });
  const result = JSON.parse(response.getContentText());
  if (!result.ok) {
    Logger.log(`Slack postMessage error: ${result.error}`);
  }
  return result.ts;
}

/**
 * 質問を処理して回答をチャンネルに投稿する
 */
export function processAndReply(question: string, channel: string, threadTs?: string): void {
  // 「調べています...」を先に投稿
  const ts = postToChannel(channel, `_「${question}」を調べています..._`, threadTs);

  try {
    // 質問をembedding化
    const queryEmbedding = generateEmbedding(question);

    // Firestoreでベクトル検索
    const results = vectorSearch(queryEmbedding, SEARCH_TOP_K);

    if (results.length === 0) {
      updateMessage(
        channel,
        ts,
        "該当する情報が見つかりませんでした。質問を変えて再度お試しください。"
      );
      return;
    }

    // 検索結果をコンテキストとしてGeminiに渡す
    const contexts = results.map((r) => ({
      title: r.document.title,
      content: r.document.content,
      url: r.document.url,
      sourceType: r.document.source_type,
    }));

    const answer = generateAnswer(question, contexts);

    // 重複を除いたソース一覧
    const uniqueSources = deduplicateSources(
      results.map((r) => ({
        title: r.document.title,
        url: r.document.url,
        sourceType: r.document.source_type,
      }))
    );

    // 「調べています...」を削除して、Block Kit形式で回答を投稿
    deleteMessage(channel, ts);

    const blocks = formatAnswerBlocks(question, answer, uniqueSources);
    postBlocksToChannel(channel, (blocks as any).blocks, answer, threadTs);
  } catch (e) {
    Logger.log(`質問処理エラー: ${e}`);
    updateMessage(channel, ts, "エラーが発生しました。しばらくしてから再度お試しください。");
  }
}

/**
 * メッセージを削除する
 */
export function deleteMessage(channel: string, ts: string): void {
  const token = getProperty("SLACK_BOT_TOKEN");
  UrlFetchApp.fetch("https://slack.com/api/chat.delete", {
    method: "post",
    headers: { Authorization: `Bearer ${token}` },
    contentType: "application/json",
    payload: JSON.stringify({ channel, ts }),
  });
}

/**
 * ソース一覧の重複を除去する
 */
export function deduplicateSources(
  sources: Array<{ title: string; url: string; sourceType: string }>
): Array<{ title: string; url: string; sourceType: string }> {
  const seen = new Set<string>();
  return sources.filter((s) => {
    const key = s.url;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
