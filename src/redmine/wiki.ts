/**
 * Redmine Wikiページ一覧を取得する
 */
function getWikiPages(): Array<{ title: string; version: number }> {
  const result = redmineFetch(`/projects/${encodeURIComponent(REDMINE_PROJECT)}/wiki/index`);
  return result.wiki_pages || [];
}

/**
 * Wikiページの本文を取得する
 */
function getWikiPageContent(title: string): { title: string; text: string; updatedOn: string } {
  const result = redmineFetch(
    `/projects/${encodeURIComponent(REDMINE_PROJECT)}/wiki/${encodeURIComponent(title)}`
  );
  const page = result.wiki_page;
  return {
    title: page.title,
    text: page.text || "",
    updatedOn: page.updated_on,
  };
}

/**
 * Wikiページの添付ファイルを取得する
 */
function getWikiAttachments(
  title: string
): Array<{ id: number; filename: string; contentUrl: string; contentType: string }> {
  const result = redmineFetch(
    `/projects/${encodeURIComponent(REDMINE_PROJECT)}/wiki/${encodeURIComponent(title)}`,
    { include: "attachments" }
  );
  const attachments = result.wiki_page.attachments || [];
  return attachments.map((a: any) => ({
    id: a.id,
    filename: a.filename,
    contentUrl: a.content_url,
    contentType: a.content_type,
  }));
}
