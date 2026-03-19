import { EMBEDDING_DIMENSIONS, EMBEDDING_MODEL } from "../config/constants";
import { getGeminiApiKey } from "../config/settings";

/**
 * Gemini text-embedding-004 でテキストをベクトル化する
 */
export function generateEmbedding(text: string): number[] {
  const apiKey = getGeminiApiKey();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${EMBEDDING_MODEL}:embedContent?key=${apiKey}`;

  const response = UrlFetchApp.fetch(url, {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify({
      model: `models/${EMBEDDING_MODEL}`,
      content: { parts: [{ text }] },
      outputDimensionality: EMBEDDING_DIMENSIONS,
    }),
  });

  const result = JSON.parse(response.getContentText());
  return result.embedding.values;
}

/**
 * 複数テキストを一括でembedding化する
 */
export function generateEmbeddingsBatch(texts: string[]): number[][] {
  const apiKey = getGeminiApiKey();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${EMBEDDING_MODEL}:batchEmbedContents?key=${apiKey}`;

  const requests = texts.map((text) => ({
    model: `models/${EMBEDDING_MODEL}`,
    content: { parts: [{ text }] },
    outputDimensionality: EMBEDDING_DIMENSIONS,
  }));

  const response = UrlFetchApp.fetch(url, {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify({ requests }),
  });

  const result = JSON.parse(response.getContentText());
  return result.embeddings.map((e: { values: number[] }) => e.values);
}
