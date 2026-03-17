/**
 * 総務部プロジェクトのチケットをページネーションで取得する
 */
function getTickets(
  offset: number = 0,
  limit: number = BATCH_SIZE
): { tickets: any[]; totalCount: number } {
  const result = redmineFetch("/issues", {
    project_id: REDMINE_PROJECT,
    tracker_id: REDMINE_TRACKERS.join("|"),
    status_id: "*",
    offset: String(offset),
    limit: String(limit),
    sort: "updated_on:desc",
  });

  return {
    tickets: result.issues || [],
    totalCount: result.total_count || 0,
  };
}

/**
 * 特定チケットの詳細を添付ファイル付きで取得する
 */
function getTicketDetail(
  issueId: number
): { id: number; subject: string; description: string; status: string; updatedOn: string; attachments: any[] } {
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
function getTicketsUpdatedSince(
  since: string,
  offset: number = 0,
  limit: number = BATCH_SIZE
): { tickets: any[]; totalCount: number } {
  const result = redmineFetch("/issues", {
    project_id: REDMINE_PROJECT,
    tracker_id: REDMINE_TRACKERS.join("|"),
    status_id: "*",
    updated_on: `>=${since}`,
    offset: String(offset),
    limit: String(limit),
    sort: "updated_on:desc",
  });

  return {
    tickets: result.issues || [],
    totalCount: result.total_count || 0,
  };
}
