import { BATCH_SIZE, REDMINE_PROJECTS, SKIP_ATTACHMENTS } from "../config/constants";
import { getRedmineUrl } from "../config/settings";
import { getDocumentCount, upsertDocument } from "../firestore/client";
import { generateEmbedding } from "../gemini/embedding";
import { indexAllNews } from "../notify/news";
import { extractTextFromAttachment } from "../redmine/attachments";
import { getTicketDetail, getTickets, getTicketsUpdatedSince } from "../redmine/tickets";
import { getWikiAttachments, getWikiPageContent, getWikiPages } from "../redmine/wiki";
import { chunkText } from "./chunker";
import { cleanRst } from "./rst_cleaner";

/**
 * バッチインデクサー: Redmineからデータを取得し、embedding化してFirestoreに保存する
 * GASの6分制限対応のため、チェーン実行方式を採用
 * 複数プロジェクト対応
 */

const MAX_EXECUTION_MS = 5 * 60 * 1000; // 5分（6分制限に余裕を持たせる）

/**
 * 実行開始からの経過時間をチェックし、制限に近い場合trueを返す
 */
export function isNearTimeLimit(startTime: number): boolean {
  return Date.now() - startTime > MAX_EXECUTION_MS;
}

/**
 * 全プロジェクトのWikiページをインデックスする（チェーン実行対応）
 */
export function indexWikiPages(): void {
  const startTime = Date.now();
  const props = PropertiesService.getScriptProperties();
  const processedJson = props.getProperty("BATCH_WIKI_PROCESSED") || "[]";
  const processed = new Set<string>(JSON.parse(processedJson));

  Logger.log(`Wiki インデックス開始 (処理済み: ${processed.size}件)`);

  for (const project of REDMINE_PROJECTS) {
    const pages = getWikiPages(project);

    for (const page of pages) {
      const key = `${project}/${page.title}`;
      if (processed.has(key)) continue;
      if (isNearTimeLimit(startTime)) {
        props.setProperty("BATCH_WIKI_PROCESSED", JSON.stringify([...processed]));
        ScriptApp.newTrigger("indexWikiPages")
          .timeBased()
          .after(60 * 1000)
          .create();
        Logger.log(`Wiki: 時間制限のため中断。次回継続 (処理済み: ${processed.size}件)`);
        return;
      }

      try {
        const detail = getWikiPageContent(project, page.title);
        const redmineUrl = getRedmineUrl();
        const url = `${redmineUrl}/projects/${encodeURIComponent(project)}/wiki/${encodeURIComponent(page.title)}`;

        let attachmentTexts = "";
        if (!SKIP_ATTACHMENTS) {
          const attachments = getWikiAttachments(project, page.title);
          for (const att of attachments) {
            const text = extractTextFromAttachment(att.contentUrl, att.filename, att.contentType);
            if (text) {
              attachmentTexts += `\n\n[添付: ${att.filename}]\n${text}`;
            }
          }
        }

        const rawText = `[${project}] ${detail.title}\n\n${detail.text}${attachmentTexts}`;
        const chunks = chunkText(cleanRst(rawText));

        for (let i = 0; i < chunks.length; i++) {
          const embedding = generateEmbedding(chunks[i]);
          const docId = `wiki_${encodeURIComponent(project)}_${encodeURIComponent(page.title)}_${i}`;
          upsertDocument(docId, {
            source_type: "wiki",
            source_id: `${project}/${page.title}`,
            title: `[${project}] ${detail.title}`,
            content: chunks[i],
            chunk_index: i,
            embedding: embedding,
            url: url,
            updated_at: detail.updatedOn,
          });
        }

        processed.add(key);
        Logger.log(`Wiki [${project}]: ${page.title} (${chunks.length} chunks)`);
      } catch (e) {
        Logger.log(`Wiki エラー [${project}]: ${page.title} - ${e}`);
        processed.add(key);
      }
    }
  }

  props.deleteProperty("BATCH_WIKI_PROCESSED");
  cleanupTriggers("indexWikiPages");
  Logger.log(`Wiki インデックス完了 (${processed.size}件)`);
}

/**
 * 全プロジェクトのチケットをバッチでインデックスする（チェーン実行対応）
 * プロジェクトインデックスとオフセットをPropertiesServiceで管理
 */
export function indexTicketsBatch(): void {
  const startTime = Date.now();
  const props = PropertiesService.getScriptProperties();
  const projectIdx = parseInt(props.getProperty("BATCH_TICKET_PROJECT_IDX") || "0", 10);
  const offset = parseInt(props.getProperty("BATCH_TICKET_OFFSET") || "0", 10);
  const lastRun = props.getProperty("BATCH_LAST_RUN") || "";

  if (projectIdx >= REDMINE_PROJECTS.length) {
    props.setProperty("BATCH_TICKET_PROJECT_IDX", "0");
    props.setProperty("BATCH_TICKET_OFFSET", "0");
    props.setProperty("BATCH_LAST_RUN", new Date().toISOString());
    cleanupTriggers("indexTicketsBatch");
    Logger.log("全プロジェクトのチケット インデックス完了");
    return;
  }

  const project = REDMINE_PROJECTS[projectIdx];
  Logger.log(`チケット インデックス [${project}]: offset=${offset}`);

  const result =
    lastRun && offset === 0
      ? getTicketsUpdatedSince(project, lastRun, offset, BATCH_SIZE)
      : getTickets(project, offset, BATCH_SIZE);

  const { tickets, totalCount } = result;
  Logger.log(`チケット [${project}]: ${tickets.length}件 / 全${totalCount}件 (offset: ${offset})`);

  let processedInBatch = 0;

  for (const ticket of tickets) {
    if (isNearTimeLimit(startTime)) {
      const resumeOffset = offset + processedInBatch;
      props.setProperty("BATCH_TICKET_OFFSET", String(resumeOffset));
      ScriptApp.newTrigger("indexTicketsBatch")
        .timeBased()
        .after(60 * 1000)
        .create();
      Logger.log(`チケット [${project}]: 時間制限のため中断。次回offset=${resumeOffset}から継続`);
      return;
    }

    try {
      const detail = getTicketDetail(ticket.id);
      const redmineUrl = getRedmineUrl();
      const url = `${redmineUrl}/issues/${detail.id}`;

      let attachmentTexts = "";
      if (!SKIP_ATTACHMENTS) {
        for (const att of detail.attachments) {
          const text = extractTextFromAttachment(att.contentUrl, att.filename, att.contentType);
          if (text) {
            attachmentTexts += `\n\n[添付: ${att.filename}]\n${text}`;
          }
        }
      }

      const rawText = `[${project}] ${detail.subject}\nステータス: ${detail.status}\n\n${detail.description}${attachmentTexts}`;
      const chunks = chunkText(cleanRst(rawText));

      for (let i = 0; i < chunks.length; i++) {
        const embedding = generateEmbedding(chunks[i]);
        const docId = `ticket_${detail.id}_${i}`;
        upsertDocument(docId, {
          source_type: "ticket",
          source_id: String(detail.id),
          title: `[${project}] ${detail.subject}`,
          content: chunks[i],
          chunk_index: i,
          embedding: embedding,
          url: url,
          updated_at: detail.updatedOn,
        });
      }

      processedInBatch++;
      Logger.log(
        `チケット [${project}]: #${detail.id} ${detail.subject} (${chunks.length} chunks)`
      );
    } catch (e) {
      processedInBatch++;
      Logger.log(`チケット エラー [${project}]: #${ticket.id} - ${e}`);
    }
  }

  // 次のバッチ or 次のプロジェクト
  const nextOffset = offset + BATCH_SIZE;
  if (nextOffset < totalCount) {
    props.setProperty("BATCH_TICKET_OFFSET", String(nextOffset));
  } else {
    // このプロジェクト完了 → 次のプロジェクトへ
    props.setProperty("BATCH_TICKET_PROJECT_IDX", String(projectIdx + 1));
    props.setProperty("BATCH_TICKET_OFFSET", "0");
  }

  ScriptApp.newTrigger("indexTicketsBatch")
    .timeBased()
    .after(60 * 1000)
    .create();
  Logger.log("次のバッチをスケジュール");
}

/**
 * 指定関数名のトリガーを削除する
 */
export function cleanupTriggers(functionName: string): void {
  for (const t of ScriptApp.getProjectTriggers()) {
    if (t.getHandlerFunction() === functionName) {
      ScriptApp.deleteTrigger(t);
    }
  }
}

/**
 * 全データの初回インデックス実行
 */
export function runFullIndex(): void {
  const props = PropertiesService.getScriptProperties();
  props.setProperty("BATCH_TICKET_PROJECT_IDX", "0");
  props.setProperty("BATCH_TICKET_OFFSET", "0");
  props.deleteProperty("BATCH_LAST_RUN");
  props.deleteProperty("BATCH_WIKI_PROCESSED");

  indexWikiPages();
  if (!PropertiesService.getScriptProperties().getProperty("BATCH_WIKI_PROCESSED")) {
    indexAllNews();
    indexTicketsBatch();
  } else {
    Logger.log(
      "Wikiインデックスが継続中。完了後にindexAllNews()とindexTicketsBatch()を実行してください。"
    );
  }
}

/**
 * 定期実行用: 差分更新
 */
export function runDailySync(): void {
  indexWikiPages();
  indexTicketsBatch();
}

/**
 * インデックス状況を確認する（デバッグ用）
 */
export function checkIndexStatus(): void {
  const props = PropertiesService.getScriptProperties();
  const count = getDocumentCount();
  const projectIdx = props.getProperty("BATCH_TICKET_PROJECT_IDX") || "0";
  const offset = props.getProperty("BATCH_TICKET_OFFSET") || "0";
  const lastRun = props.getProperty("BATCH_LAST_RUN") || "未実行";
  const wikiProcessed = props.getProperty("BATCH_WIKI_PROCESSED") || "完了";

  Logger.log("=== インデックス状況 ===");
  Logger.log(`対象プロジェクト: ${REDMINE_PROJECTS.join(", ")}`);
  Logger.log(`Firestoreドキュメント数: ${count}`);
  Logger.log(`チケット処理中プロジェクト: ${REDMINE_PROJECTS[parseInt(projectIdx, 10)] || "完了"}`);
  Logger.log(`チケットバッチoffset: ${offset}`);
  Logger.log(`最終同期日時: ${lastRun}`);
  Logger.log(`Wiki処理状況: ${wikiProcessed === "完了" ? "完了" : "進行中"}`);
}
