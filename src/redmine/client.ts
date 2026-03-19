import { getRedmineApiKey, getRedmineUrl } from "../config/settings";

/**
 * Redmine REST API クライアント
 */
export function redmineFetch(path: string, params: Record<string, string> = {}): any {
  const baseUrl = getRedmineUrl();
  const apiKey = getRedmineApiKey();

  const queryString = Object.entries(params)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join("&");

  const url = `${baseUrl}${path}.json${queryString ? `?${queryString}` : ""}`;

  const response = UrlFetchApp.fetch(url, {
    method: "get",
    headers: { "X-Redmine-API-Key": apiKey },
  });

  return JSON.parse(response.getContentText());
}
