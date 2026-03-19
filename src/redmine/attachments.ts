import { getRedmineApiKey } from "../config/settings";
import {
  extractTextFromExcel,
  extractTextFromImage,
  extractTextFromWord,
} from "../gemini/extraction";

/**
 * Redmineから添付ファイルをダウンロードしてBlobとして返す
 */
export function downloadAttachment(
  contentUrl: string,
  filename: string
): GoogleAppsScript.Base.Blob {
  const apiKey = getRedmineApiKey();
  const response = UrlFetchApp.fetch(contentUrl, {
    headers: { "X-Redmine-API-Key": apiKey },
  });
  return response.getBlob().setName(filename);
}

/**
 * 添付ファイルからテキストを抽出する
 */
export function extractTextFromAttachment(
  contentUrl: string,
  filename: string,
  contentType: string
): string | null {
  try {
    const blob = downloadAttachment(contentUrl, filename);

    if (contentType.startsWith("image/")) {
      return extractTextFromImage(blob);
    }
    if (contentType === "application/pdf") {
      return extractTextFromImage(blob);
    }
    if (
      contentType === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
      contentType === "application/vnd.ms-excel"
    ) {
      return extractTextFromExcel(blob);
    }
    if (
      contentType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      contentType === "application/msword"
    ) {
      return extractTextFromWord(blob);
    }

    return null;
  } catch (e) {
    Logger.log(`添付ファイル処理エラー: ${filename} - ${e}`);
    return null;
  }
}
