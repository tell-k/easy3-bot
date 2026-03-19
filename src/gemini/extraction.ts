import { GENERATION_MODEL } from "../config/constants";
import { getGeminiApiKey } from "../config/settings";

/**
 * Gemini で画像/PDFからテキストを抽出する
 */
export function extractTextFromImage(imageBlob: GoogleAppsScript.Base.Blob): string {
  const apiKey = getGeminiApiKey();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GENERATION_MODEL}:generateContent?key=${apiKey}`;

  const base64Data = Utilities.base64Encode(imageBlob.getBytes());
  const mimeType = imageBlob.getContentType();

  const response = UrlFetchApp.fetch(url, {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                mimeType: mimeType,
                data: base64Data,
              },
            },
            {
              text: "この画像/ドキュメントの内容をテキストとして詳細に書き起こしてください。図表がある場合はその構造も説明してください。",
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 4096,
      },
    }),
  });

  const result = JSON.parse(response.getContentText());
  return result.candidates[0].content.parts[0].text;
}

/**
 * Excel → テキスト抽出（Drive APIでSpreadsheet変換）
 */
export function extractTextFromExcel(fileBlob: GoogleAppsScript.Base.Blob): string {
  const file = Drive.Files?.create(
    { name: "temp_convert", mimeType: MimeType.GOOGLE_SHEETS },
    fileBlob
  );
  const fileId = file?.id ?? "";
  const spreadsheet = SpreadsheetApp.openById(fileId);
  const texts: string[] = [];

  for (const sheet of spreadsheet.getSheets()) {
    const data = sheet.getDataRange().getValues();
    texts.push(`[シート: ${sheet.getName()}]\n${data.map((row) => row.join("\t")).join("\n")}`);
  }

  DriveApp.getFileById(fileId).setTrashed(true);
  return texts.join("\n\n");
}

/**
 * Word → テキスト抽出（Drive APIでDocs変換）
 */
export function extractTextFromWord(fileBlob: GoogleAppsScript.Base.Blob): string {
  const file = Drive.Files?.create(
    { name: "temp_convert", mimeType: MimeType.GOOGLE_DOCS },
    fileBlob
  );
  const fileId = file?.id ?? "";
  const doc = DocumentApp.openById(fileId);
  const text = doc.getBody().getText();

  DriveApp.getFileById(fileId).setTrashed(true);
  return text;
}
