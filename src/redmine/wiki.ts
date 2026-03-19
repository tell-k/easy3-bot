import { redmineFetch } from "./client";

/**
 * Redmine Wikiページ一覧を取得する
 */
export function getWikiPages(project: string): Array<{ title: string; version: number }> {
  const result = redmineFetch(`/projects/${encodeURIComponent(project)}/wiki/index`);
  return result.wiki_pages || [];
}

/**
 * Wikiページの本文を取得する
 */
export function getWikiPageContent(
  project: string,
  title: string
): { title: string; text: string; updatedOn: string } {
  const result = redmineFetch(
    `/projects/${encodeURIComponent(project)}/wiki/${encodeURIComponent(title)}`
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
export function getWikiAttachments(
  project: string,
  title: string
): Array<{ id: number; filename: string; contentUrl: string; contentType: string }> {
  const result = redmineFetch(
    `/projects/${encodeURIComponent(project)}/wiki/${encodeURIComponent(title)}`,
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
