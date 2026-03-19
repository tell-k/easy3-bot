import { describe, expect, it } from "vitest";
import { cleanRst } from "../src/batch/rst_cleaner";

describe("cleanRst", () => {
  it("空文字列はそのまま返す", () => {
    expect(cleanRst("")).toBe("");
  });

  it("プレーンテキストはそのまま返す", () => {
    expect(cleanRst("普通のテキストです")).toBe("普通のテキストです");
  });

  it("見出し装飾を除去する", () => {
    const input = "見出し\n======\n\n本文です";
    const result = cleanRst(input);
    expect(result).not.toContain("======");
    expect(result).toContain("見出し");
    expect(result).toContain("本文です");
  });

  it("ディレクティブを除去する", () => {
    const input = ".. note::\n   これは注意です\n\n本文";
    const result = cleanRst(input);
    expect(result).not.toContain(".. note::");
    expect(result).toContain("本文");
  });

  it("画像ディレクティブを除去する", () => {
    const input = ".. image:: /path/to/image.png\n   :width: 400px\n\n本文";
    const result = cleanRst(input);
    expect(result).not.toContain(".. image::");
    expect(result).not.toContain(":width:");
    expect(result).toContain("本文");
  });

  it("インラインリテラルを中身だけにする", () => {
    expect(cleanRst("``code``を実行する")).toBe("codeを実行する");
  });

  it("強調を中身だけにする", () => {
    expect(cleanRst("**太字**と*斜体*")).toBe("太字と斜体");
  });

  it("ロール参照を中身だけにする", () => {
    expect(cleanRst(":ref:`ページ名`を参照")).toBe("ページ名を参照");
    expect(cleanRst(":doc:`文書名`")).toBe("文書名");
  });

  it("リンクをテキストだけにする", () => {
    expect(cleanRst("`Google <https://google.com>`_")).toBe("Google");
  });

  it("無名リンクをテキストだけにする", () => {
    expect(cleanRst("`リンク`__")).toBe("リンク");
  });

  it("脚注参照を除去する", () => {
    expect(cleanRst("テキスト [1]_ です")).toBe("テキスト  です");
    expect(cleanRst("テキスト [#label]_ です")).toBe("テキスト  です");
  });

  it("置換参照を中身だけにする", () => {
    expect(cleanRst("|置換テキスト|")).toBe("置換テキスト");
  });

  it("テーブル罫線を除去する", () => {
    const input = "+------+------+\n| A    | B    |\n+------+------+";
    const result = cleanRst(input);
    expect(result).not.toContain("+------+");
    expect(result).toContain("A");
    expect(result).toContain("B");
  });

  it("連続する空行を1つにまとめる", () => {
    const input = "段落1\n\n\n\n\n段落2";
    const result = cleanRst(input);
    expect(result).toBe("段落1\n\n段落2");
  });

  it("複合的なreST文書をクリーンにする", () => {
    const input = `有給休暇申請
==============

.. note::
   重要なお知らせ

**申請方法**: :ref:\`申請フォーム\`から申請してください。

詳細は \`マニュアル <https://example.com>\`_ を参照。`;

    const result = cleanRst(input);
    expect(result).not.toContain("==============");
    expect(result).not.toContain(".. note::");
    expect(result).not.toContain("**");
    expect(result).not.toContain(":ref:");
    expect(result).toContain("有給休暇申請");
    expect(result).toContain("申請方法");
    expect(result).toContain("申請フォーム");
    expect(result).toContain("マニュアル");
  });
});
