import { BATCH_SIZE, REDMINE_PROJECTS } from "../config/constants";
import { redmineFetch } from "./client";

/**
 * Redmine ニュース取得
 */

/**
 * プロジェクトのニュース一覧を取得する
 */
export function getNews(
  project: string,
  offset: number = 0,
  limit: number = BATCH_SIZE
): { news: any[]; totalCount: number } {
  const result = redmineFetch(`/projects/${encodeURIComponent(project)}/news`, {
    offset: String(offset),
    limit: String(limit),
  });

  return {
    news: result.news || [],
    totalCount: result.total_count || 0,
  };
}

/**
 * 指定日時以降に作成されたニュースを全プロジェクトから取得する
 */
export function getNewsSince(since: string): any[] {
  const allNews: any[] = [];

  for (const project of REDMINE_PROJECTS) {
    let offset = 0;

    while (true) {
      const result = getNews(project, offset, BATCH_SIZE);
      const filtered = result.news.filter((n: any) => new Date(n.created_on) > new Date(since));

      if (filtered.length === 0 && result.news.length > 0) {
        break;
      }

      allNews.push(...filtered);

      if (offset + BATCH_SIZE >= result.totalCount) break;
      offset += BATCH_SIZE;
    }
  }

  return allNews;
}
