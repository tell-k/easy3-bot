import { FIRESTORE_COLLECTION, SEARCH_TOP_K } from "../config/constants";
import { getGcpProjectId } from "../config/settings";
import type { SearchResult, SoumuDocument } from "./types";

/**
 * Firestore REST API クライアント
 * GASのOAuthトークンを使ってFirestoreにアクセスする
 */
function getFirestoreBaseUrl(): string {
  const projectId = getGcpProjectId();
  return `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;
}

function getFirestoreHeaders(): Record<string, string> {
  return {
    Authorization: `Bearer ${ScriptApp.getOAuthToken()}`,
    "Content-Type": "application/json",
  };
}

/**
 * embeddingをFirestore REST APIのベクトル値形式に変換する
 */
function toFirestoreVector(embedding: number[]): object {
  return {
    mapValue: {
      fields: {
        __type__: { stringValue: "__vector__" },
        value: {
          arrayValue: {
            values: embedding.map((v) => ({ doubleValue: v })),
          },
        },
      },
    },
  };
}

/**
 * ドキュメントをupsertする
 */
export function upsertDocument(docId: string, doc: SoumuDocument): void {
  const baseUrl = getFirestoreBaseUrl();
  const url = `${baseUrl}/${FIRESTORE_COLLECTION}/${docId}`;

  const firestoreDoc = {
    fields: {
      source_type: { stringValue: doc.source_type },
      source_id: { stringValue: doc.source_id },
      title: { stringValue: doc.title },
      content: { stringValue: doc.content },
      chunk_index: { integerValue: doc.chunk_index },
      embedding: toFirestoreVector(doc.embedding),
      url: { stringValue: doc.url },
      updated_at: { stringValue: doc.updated_at },
    },
  };

  UrlFetchApp.fetch(url, {
    method: "patch",
    headers: getFirestoreHeaders(),
    payload: JSON.stringify(firestoreDoc),
  });
}

/**
 * ベクトル検索（KNN）を実行する
 */
export function vectorSearch(
  queryEmbedding: number[],
  topK: number = SEARCH_TOP_K
): SearchResult[] {
  const projectId = getGcpProjectId();
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents:runQuery`;

  const query = {
    structuredQuery: {
      from: [{ collectionId: FIRESTORE_COLLECTION }],
      findNearest: {
        vectorField: { fieldPath: "embedding" },
        queryVector: toFirestoreVector(queryEmbedding),
        distanceType: "COSINE",
        limit: { value: topK },
      },
      select: {
        fields: [
          { fieldPath: "source_type" },
          { fieldPath: "source_id" },
          { fieldPath: "title" },
          { fieldPath: "content" },
          { fieldPath: "url" },
          { fieldPath: "chunk_index" },
          { fieldPath: "updated_at" },
        ],
      },
    },
  };

  const response = UrlFetchApp.fetch(url, {
    method: "post",
    headers: getFirestoreHeaders(),
    payload: JSON.stringify(query),
  });

  const results = JSON.parse(response.getContentText());
  if (!Array.isArray(results)) return [];

  return results
    .filter((r: any) => r.document)
    .map((r: any) => {
      const fields = r.document.fields;
      return {
        document: {
          source_type: fields.source_type.stringValue,
          source_id: fields.source_id.stringValue,
          title: fields.title.stringValue,
          content: fields.content.stringValue,
          chunk_index: parseInt(fields.chunk_index.integerValue, 10),
          url: fields.url.stringValue,
          updated_at: fields.updated_at.stringValue,
          embedding: [],
        } as SoumuDocument,
        distance: r.distance || 0,
      };
    });
}

/**
 * ドキュメントを削除する
 */
export function deleteDocument(docId: string): void {
  const baseUrl = getFirestoreBaseUrl();
  const url = `${baseUrl}/${FIRESTORE_COLLECTION}/${docId}`;

  UrlFetchApp.fetch(url, {
    method: "delete",
    headers: getFirestoreHeaders(),
  });
}

/**
 * コレクション内の全ドキュメント数を取得する（進捗確認用）
 */
export function getDocumentCount(): number {
  const url = `${getFirestoreBaseUrl()}:runAggregationQuery`;
  const query = {
    structuredAggregationQuery: {
      structuredQuery: {
        from: [{ collectionId: FIRESTORE_COLLECTION }],
      },
      aggregations: [{ alias: "count", count: {} }],
    },
  };

  const response = UrlFetchApp.fetch(url, {
    method: "post",
    headers: getFirestoreHeaders(),
    payload: JSON.stringify(query),
  });

  const results = JSON.parse(response.getContentText());
  return parseInt(results[0]?.result?.aggregateFields?.count?.integerValue || "0", 10);
}
