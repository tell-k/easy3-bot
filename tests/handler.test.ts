import { describe, expect, it } from "vitest";
import { deduplicateSources } from "../src/slack/handler";

describe("deduplicateSources", () => {
  it("重複なしの場合はそのまま返す", () => {
    const sources = [
      { title: "A", url: "https://example.com/a", sourceType: "wiki" },
      { title: "B", url: "https://example.com/b", sourceType: "ticket" },
    ];
    expect(deduplicateSources(sources)).toEqual(sources);
  });

  it("同じURLの重複を除去する", () => {
    const sources = [
      { title: "A", url: "https://example.com/a", sourceType: "wiki" },
      { title: "A chunk2", url: "https://example.com/a", sourceType: "wiki" },
      { title: "B", url: "https://example.com/b", sourceType: "ticket" },
    ];
    const result = deduplicateSources(sources);
    expect(result).toHaveLength(2);
    expect(result[0].title).toBe("A");
    expect(result[1].title).toBe("B");
  });

  it("空配列は空配列を返す", () => {
    expect(deduplicateSources([])).toEqual([]);
  });

  it("全て同じURLの場合は1件だけ返す", () => {
    const sources = [
      { title: "A1", url: "https://example.com/a", sourceType: "wiki" },
      { title: "A2", url: "https://example.com/a", sourceType: "wiki" },
      { title: "A3", url: "https://example.com/a", sourceType: "wiki" },
    ];
    const result = deduplicateSources(sources);
    expect(result).toHaveLength(1);
    expect(result[0].title).toBe("A1");
  });
});
