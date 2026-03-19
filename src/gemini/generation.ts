import { GENERATION_MODEL } from "../config/constants";
import { getGeminiApiKey } from "../config/settings";

/**
 * Gemini Flash でRAG回答を生成する
 */
export function generateAnswer(
  question: string,
  contexts: Array<{ title: string; content: string; url: string; sourceType: string }>
): string {
  const apiKey = getGeminiApiKey();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GENERATION_MODEL}:generateContent?key=${apiKey}`;

  const contextText = contexts
    .map(
      (c, i) =>
        `【参照${i + 1}】[${c.sourceType === "wiki" ? "Wiki" : c.sourceType === "news" ? "ニュース" : "チケット"}] ${c.title}\nURL: ${c.url}\n${c.content}`
    )
    .join("\n\n---\n\n");

  const prompt = `あなたは会社の総務部のアシスタントです。
以下の社内ドキュメントを参考に、質問に正確に回答してください。

ルール:
- 社内ドキュメントに記載されている情報のみに基づいて回答すること
- 回答の根拠となったドキュメントのタイトルとURLを末尾に記載すること
- ドキュメントに該当する情報がない場合は「該当する情報が見つかりませんでした」と回答すること
- 簡潔にわかりやすく回答すること

---
社内ドキュメント:
${contextText}

---
質問: ${question}`;

  const response = UrlFetchApp.fetch(url, {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 2048,
      },
    }),
  });

  const result = JSON.parse(response.getContentText());
  return result.candidates[0].content.parts[0].text;
}
