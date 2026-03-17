/**
 * Gemini で画像/PDFからテキストを抽出する
 */
function extractTextFromImage(imageBlob: GoogleAppsScript.Base.Blob): string {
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
function extractTextFromExcel(fileBlob: GoogleAppsScript.Base.Blob): string {
  const file = Drive.Files!.create(
    { name: "temp_convert", mimeType: MimeType.GOOGLE_SHEETS },
    fileBlob
  );
  const spreadsheet = SpreadsheetApp.openById(file.id!);
  const texts: string[] = [];

  spreadsheet.getSheets().forEach((sheet) => {
    const data = sheet.getDataRange().getValues();
    texts.push(
      `[シート: ${sheet.getName()}]\n` +
        data.map((row) => row.join("\t")).join("\n")
    );
  });

  DriveApp.getFileById(file.id!).setTrashed(true);
  return texts.join("\n\n");
}

/**
 * Word → テキスト抽出（Drive APIでDocs変換）
 */
function extractTextFromWord(fileBlob: GoogleAppsScript.Base.Blob): string {
  const file = Drive.Files!.create(
    { name: "temp_convert", mimeType: MimeType.GOOGLE_DOCS },
    fileBlob
  );
  const doc = DocumentApp.openById(file.id!);
  const text = doc.getBody().getText();

  DriveApp.getFileById(file.id!).setTrashed(true);
  return text;
}
