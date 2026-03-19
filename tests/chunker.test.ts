import { describe, expect, it } from "vitest";
import { chunkText } from "../src/batch/chunker";

describe("chunkText", () => {
  it("空文字列は空配列を返す", () => {
    expect(chunkText("")).toEqual([]);
    expect(chunkText("   ")).toEqual([]);
  });

  it("maxLength以下のテキストはそのまま1チャンクになる", () => {
    const text = "短いテキスト";
    expect(chunkText(text, 100)).toEqual([text]);
  });

  it("段落区切りで分割される", () => {
    const text = "段落1の内容です\n\n段落2の内容です\n\n段落3の内容です";
    const chunks = chunkText(text, 15);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(15);
  });

  it("段落が収まる場合は結合される", () => {
    const text = "短い1\n\n短い2";
    const chunks = chunkText(text, 100);
    expect(chunks).toEqual(["短い1\n\n短い2"]);
  });

  it("長い段落は文単位で分割される", () => {
    const text = "これは長い文です。次の文もあります。さらに続きます。最後の文です。";
    const chunks = chunkText(text, 30);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(30);
  });

  it("句点のない非常に長いテキストはmaxLengthで切られる", () => {
    const text = "あ".repeat(200);
    const chunks = chunkText(text, 100);
    expect(chunks[0].length).toBeLessThanOrEqual(100);
  });

  it("複数の空行があっても正しく分割される", () => {
    const text = "段落1\n\n\n\n段落2";
    const chunks = chunkText(text, 100);
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toContain("段落1");
    expect(chunks[0]).toContain("段落2");
  });
});
