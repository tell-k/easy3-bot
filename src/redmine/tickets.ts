import { BATCH_SIZE, REDMINE_TRACKERS } from "../config/constants";
import { redmineFetch } from "./client";

/**
 * プロジェクトのチケットをページネーションで取得する
 */
export function getTickets(
  project: string,
  offset: number = 0,
  limit: number = BATCH_SIZE
): { tickets: any[]; totalCount: number } {
  const params: Record<string, string> = {
    project_id: project,
    status_id: "*",
    offset: String(offset),
    limit: String(limit),
    sort: "updated_on:desc",
  };
  if (REDMINE_TRACKERS.length > 0) {
    params.tracker_id = REDMINE_TRACKERS.join("|");
  }
  const result = redmineFetch("/issues", params);

  return {
    tickets: result.issues || [],
    totalCount: result.total_count || 0,
  };
}

/**
 * 特定チケットの詳細を添付ファイル付きで取得する
 */
export function getTicketDetail(issueId: number): {
  id: number;
  subject: string;
  description: string;
  status: string;
  updatedOn: string;
  attachments: any[];
} {
  const result = redmineFetch(`/issues/${issueId}`, {
    include: "attachments",
  });
  const issue = result.issue;
  return {
    id: issue.id,
    subject: issue.subject,
    description: issue.description || "",
    status: issue.status.name,
    updatedOn: issue.updated_on,
    attachments: (issue.attachments || []).map((a: any) => ({
      id: a.id,
      filename: a.filename,
      contentUrl: a.content_url,
      contentType: a.content_type,
    })),
  };
}

/**
 * 更新日時でフィルタしてチケットを取得（差分更新用）
 */
export function getTicketsUpdatedSince(
  project: string,
  since: string,
  offset: number = 0,
  limit: number = BATCH_SIZE
): { tickets: any[]; totalCount: number } {
  const params: Record<string, string> = {
    project_id: project,
    status_id: "*",
    updated_on: `>=${since}`,
    offset: String(offset),
    limit: String(limit),
    sort: "updated_on:desc",
  };
  if (REDMINE_TRACKERS.length > 0) {
    params.tracker_id = REDMINE_TRACKERS.join("|");
  }
  const result = redmineFetch("/issues", params);

  return {
    tickets: result.issues || [],
    totalCount: result.total_count || 0,
  };
}
