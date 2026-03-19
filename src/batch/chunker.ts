import { CHUNK_MAX_LENGTH } from "../config/constants";

/**
 * テキストをチャンクに分割する
 * 段落（空行）区切りで分割し、最大長を超える場合は文単位で分割
 */
export function chunkText(text: string, maxLength: number = CHUNK_MAX_LENGTH): string[] {
  if (!text || text.trim().length === 0) return [];
  if (text.length <= maxLength) return [text];

  const paragraphs = text.split(/\n\n+/);
  const chunks: string[] = [];
  let current = "";

  for (const para of paragraphs) {
    if (current.length + para.length + 2 <= maxLength) {
      current = current ? `${current}\n\n${para}` : para;
    } else {
      if (current) chunks.push(current);
      if (para.length <= maxLength) {
        current = para;
      } else {
        const sentences = para.split(/(?<=[。．.！!？?\n])/);
        current = "";
        for (const sentence of sentences) {
          if (current.length + sentence.length <= maxLength) {
            current += sentence;
          } else {
            if (current) chunks.push(current);
            current = sentence.length > maxLength ? sentence.substring(0, maxLength) : sentence;
          }
        }
      }
    }
  }
  if (current) chunks.push(current);

  return chunks;
}
