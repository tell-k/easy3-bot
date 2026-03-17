/**
 * バッチインデクサー: Redmineからデータを取得し、embedding化してFirestoreに保存する
 * GASの6分制限対応のため、チェーン実行方式を採用
 */

const MAX_EXECUTION_MS = 5 * 60 * 1000; // 5分（6分制限に余裕を持たせる）

/**
 * 実行開始からの経過時間をチェックし、制限に近い場合trueを返す
 */
function isNearTimeLimit(startTime: number): boolean {
  return Date.now() - startTime > MAX_EXECUTION_MS;
}

/**
 * Wiki全ページをインデックスする（チェーン実行対応）
 */
function indexWikiPages(): void {
  const startTime = Date.now();
  const props = PropertiesService.getScriptProperties();
  const processedJson = props.getProperty("BATCH_WIKI_PROCESSED") || "[]";
  const processed = new Set<string>(JSON.parse(processedJson));

  Logger.log(`Wiki インデックス開始 (処理済み: ${processed.size}件)`);
  const pages = getWikiPages();

  for (const page of pages) {
    if (processed.has(page.title)) continue;
    if (isNearTimeLimit(startTime)) {
      props.setProperty("BATCH_WIKI_PROCESSED", JSON.stringify([...processed]));
      ScriptApp.newTrigger("indexWikiPages")
        .timeBased()
        .after(60 * 1000)
        .create();
      Logger.log(`Wiki: 時間制限のため中断。次回継続 (処理済み: ${processed.size}/${pages.length})`);
      return;
    }

    try {
      const detail = getWikiPageContent(page.title);
      const redmineUrl = getRedmineUrl();
      const url = `${redmineUrl}/projects/${encodeURIComponent(REDMINE_PROJECT)}/wiki/${encodeURIComponent(page.title)}`;

      // 添付ファイルのテキストも取得
      const attachments = getWikiAttachments(page.title);
      let attachmentTexts = "";
      for (const att of attachments) {
        const text = extractTextFromAttachment(
          att.contentUrl,
          att.filename,
          att.contentType
        );
        if (text) {
          attachmentTexts += `\n\n[添付: ${att.filename}]\n${text}`;
        }
      }

      const fullText = `${detail.title}\n\n${detail.text}${attachmentTexts}`;
      const chunks = chunkText(fullText);

      for (let i = 0; i < chunks.length; i++) {
        const embedding = generateEmbedding(chunks[i]);
        const docId = `wiki_${encodeURIComponent(page.title)}_${i}`;
        upsertDocument(docId, {
          source_type: "wiki",
          source_id: page.title,
          title: detail.title,
          content: chunks[i],
          chunk_index: i,
          embedding: embedding,
          url: url,
          updated_at: detail.updatedOn,
        });
      }

      processed.add(page.title);
      Logger.log(`Wiki: ${page.title} (${chunks.length} chunks)`);
    } catch (e) {
      Logger.log(`Wiki エラー: ${page.title} - ${e}`);
      processed.add(page.title); // エラーでもスキップして進める
    }
  }

  // 完了 → 状態をリセット
  props.deleteProperty("BATCH_WIKI_PROCESSED");
  cleanupTriggers("indexWikiPages");
  Logger.log(`Wiki インデックス完了 (${processed.size}件)`);
}

/**
 * チケットをバッチでインデックスする（チェーン実行対応）
 */
function indexTicketsBatch(): void {
  const startTime = Date.now();
  const props = PropertiesService.getScriptProperties();
  const offset = parseInt(
    props.getProperty("BATCH_TICKET_OFFSET") || "0",
    10
  );
  const lastRun = props.getProperty("BATCH_LAST_RUN") || "";

  Logger.log(`チケット インデックス開始: offset=${offset}`);

  let result;
  if (lastRun && offset === 0) {
    result = getTicketsUpdatedSince(lastRun, offset, BATCH_SIZE);
  } else {
    result = getTickets(offset, BATCH_SIZE);
  }

  const { tickets, totalCount } = result;
  Logger.log(
    `チケット: ${tickets.length}件 / 全${totalCount}件 (offset: ${offset})`
  );

  let processedInBatch = 0;

  for (const ticket of tickets) {
    if (isNearTimeLimit(startTime)) {
      // 時間切れ: 現在のoffset + 処理済み分で次回再開
      const resumeOffset = offset + processedInBatch;
      props.setProperty("BATCH_TICKET_OFFSET", String(resumeOffset));
      ScriptApp.newTrigger("indexTicketsBatch")
        .timeBased()
        .after(60 * 1000)
        .create();
      Logger.log(
        `チケット: 時間制限のため中断。次回offset=${resumeOffset}から継続`
      );
      return;
    }

    try {
      const detail = getTicketDetail(ticket.id);
      const redmineUrl = getRedmineUrl();
      const url = `${redmineUrl}/issues/${detail.id}`;

      // 添付ファイルのテキスト取得
      let attachmentTexts = "";
      for (const att of detail.attachments) {
        const text = extractTextFromAttachment(
          att.contentUrl,
          att.filename,
          att.contentType
        );
        if (text) {
          attachmentTexts += `\n\n[添付: ${att.filename}]\n${text}`;
        }
      }

      const fullText = `${detail.subject}\nステータス: ${detail.status}\n\n${detail.description}${attachmentTexts}`;
      const chunks = chunkText(fullText);

      for (let i = 0; i < chunks.length; i++) {
        const embedding = generateEmbedding(chunks[i]);
        const docId = `ticket_${detail.id}_${i}`;
        upsertDocument(docId, {
          source_type: "ticket",
          source_id: String(detail.id),
          title: detail.subject,
          content: chunks[i],
          chunk_index: i,
          embedding: embedding,
          url: url,
          updated_at: detail.updatedOn,
        });
      }

      processedInBatch++;
      Logger.log(
        `チケット: #${detail.id} ${detail.subject} (${chunks.length} chunks)`
      );
    } catch (e) {
      processedInBatch++;
      Logger.log(`チケット エラー: #${ticket.id} - ${e}`);
    }
  }

  // 次のバッチがあるかチェック
  const nextOffset = offset + BATCH_SIZE;
  if (nextOffset < totalCount) {
    props.setProperty("BATCH_TICKET_OFFSET", String(nextOffset));
    ScriptApp.newTrigger("indexTicketsBatch")
      .timeBased()
      .after(60 * 1000)
      .create();
    Logger.log(`次のバッチをスケジュール: offset=${nextOffset}`);
  } else {
    // 完了
    props.setProperty("BATCH_TICKET_OFFSET", "0");
    props.setProperty("BATCH_LAST_RUN", new Date().toISOString());
    cleanupTriggers("indexTicketsBatch");
    Logger.log("チケット インデックス完了");
  }
}

/**
 * 指定関数名のトリガーを削除する
 */
function cleanupTriggers(functionName: string): void {
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === functionName)
    .forEach((t) => ScriptApp.deleteTrigger(t));
}

/**
 * 全データの初回インデックス実行
 */
function runFullIndex(): void {
  const props = PropertiesService.getScriptProperties();
  props.setProperty("BATCH_TICKET_OFFSET", "0");
  props.deleteProperty("BATCH_LAST_RUN");
  props.deleteProperty("BATCH_WIKI_PROCESSED");

  indexWikiPages();
  // Wikiが時間内に終わればチケットも開始
  if (!PropertiesService.getScriptProperties().getProperty("BATCH_WIKI_PROCESSED")) {
    indexTicketsBatch();
  } else {
    // Wikiが未完了の場合、チケットはWiki完了後に手動でindexTicketsBatch()を実行
    Logger.log("Wikiインデックスが継続中。完了後にindexTicketsBatch()を実行してください。");
  }
}

/**
 * 定期実行用: 差分更新
 */
function runDailySync(): void {
  indexWikiPages();
  indexTicketsBatch();
}

/**
 * インデックス状況を確認する（デバッグ用）
 */
function checkIndexStatus(): void {
  const props = PropertiesService.getScriptProperties();
  const count = getDocumentCount();
  const offset = props.getProperty("BATCH_TICKET_OFFSET") || "0";
  const lastRun = props.getProperty("BATCH_LAST_RUN") || "未実行";
  const wikiProcessed = props.getProperty("BATCH_WIKI_PROCESSED") || "完了";

  Logger.log(`=== インデックス状況 ===`);
  Logger.log(`Firestoreドキュメント数: ${count}`);
  Logger.log(`チケットバッチoffset: ${offset}`);
  Logger.log(`最終同期日時: ${lastRun}`);
  Logger.log(`Wiki処理状況: ${wikiProcessed === "完了" ? "完了" : "進行中"}`);
}
