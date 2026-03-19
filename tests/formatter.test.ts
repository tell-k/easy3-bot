import { describe, expect, it } from "vitest";
import { formatAnswerBlocks } from "../src/slack/formatter";

describe("formatAnswerBlocks", () => {
  it("正しいBlock Kit構造を返す", () => {
    const result = formatAnswerBlocks("有給の申請方法は？", "○○システムから申請できます。", [
      { title: "有給休暇", url: "https://example.com/wiki/vacation", sourceType: "wiki" },
    ]) as any;

    expect(result.response_type).toBe("in_channel");
    expect(result.blocks).toHaveLength(5);
    expect(result.blocks[0].type).toBe("section");
    expect(result.blocks[0].text.text).toContain("有給の申請方法は？");
    expect(result.blocks[1].type).toBe("divider");
    expect(result.blocks[2].text.text).toContain("○○システムから申請できます。");
  });

  it("Wikiソースが正しくフォーマットされる", () => {
    const result = formatAnswerBlocks("質問", "回答", [
      { title: "ページA", url: "https://example.com/a", sourceType: "wiki" },
    ]) as any;

    const contextText = result.blocks[4].elements[0].text;
    expect(contextText).toContain("Wiki");
    expect(contextText).toContain("<https://example.com/a|ページA>");
  });

  it("チケットソースが正しくフォーマットされる", () => {
    const result = formatAnswerBlocks("質問", "回答", [
      { title: "チケット#123", url: "https://example.com/issues/123", sourceType: "ticket" },
    ]) as any;

    const contextText = result.blocks[4].elements[0].text;
    expect(contextText).toContain("チケット");
  });

  it("複数ソースが改行区切りで表示される", () => {
    const result = formatAnswerBlocks("質問", "回答", [
      { title: "A", url: "https://example.com/a", sourceType: "wiki" },
      { title: "B", url: "https://example.com/b", sourceType: "ticket" },
    ]) as any;

    const contextText = result.blocks[4].elements[0].text;
    expect(contextText).toContain("• <https://example.com/a|A> (Wiki)");
    expect(contextText).toContain("• <https://example.com/b|B> (チケット)");
  });
});
