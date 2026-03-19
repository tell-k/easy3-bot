/**
 * ReStructuredText 記法を除去してプレーンテキスト化する
 */
export function cleanRst(text: string): string {
  if (!text) return "";

  let cleaned = text;

  // ディレクティブ行を除去（.. note::, .. image::, .. code-block:: 等）
  cleaned = cleaned.replace(/^\.\.\s+\w[^:]*::.*$/gm, "");

  // ディレクティブのオプション行を除去（:align:, :width: 等）
  cleaned = cleaned.replace(/^\s+:[a-zA-Z_-]+:.*$/gm, "");

  // 見出し装飾（=, -, ~, ^, " のみで構成される行）
  cleaned = cleaned.replace(/^[=\-~^"#*+`.]{3,}$/gm, "");

  // ロール参照を中身のテキストだけにする（:ref:`テキスト`, :doc:`テキスト` 等）
  cleaned = cleaned.replace(/:[a-zA-Z_-]+:`([^`]*)`/g, "$1");

  // インラインリテラル ``code`` → code
  cleaned = cleaned.replace(/``([^`]*)``/g, "$1");

  // 強調 **bold** → bold, *italic* → italic
  cleaned = cleaned.replace(/\*\*([^*]*)\*\*/g, "$1");
  cleaned = cleaned.replace(/\*([^*]*)\*/g, "$1");

  // リンク `テキスト <URL>`_ → テキスト
  cleaned = cleaned.replace(/`([^<]*)<[^>]+>`_/g, "$1");

  // 無名リンク `テキスト`__ → テキスト
  cleaned = cleaned.replace(/`([^`]*)`__/g, "$1");

  // 参照リンク `テキスト`_ → テキスト
  cleaned = cleaned.replace(/`([^`]*)`_/g, "$1");

  // 脚注参照 [#label]_ や [1]_ → 除去
  cleaned = cleaned.replace(/\[(?:#?\w+|\d+)\]_/g, "");

  // 置換参照 |テキスト| → テキスト
  cleaned = cleaned.replace(/\|([^|]*)\|/g, "$1");

  // コメント（.. で始まり内容がない、または空白のみの行）
  cleaned = cleaned.replace(/^\.\.\s*$/gm, "");

  // テーブル罫線（+---+---+ や | で囲まれた罫線）
  cleaned = cleaned.replace(/^\+[-=+]+\+$/gm, "");

  // グリッドテーブルのセル区切り | を除去して中身だけ残す
  cleaned = cleaned.replace(/^\|(.+)\|$/gm, (_match, content) => {
    return content.replace(/\|/g, " ").trim();
  });

  // 連続する空行を1つにまとめる
  cleaned = cleaned.replace(/\n{3,}/g, "\n\n");

  // 先頭と末尾の空白を除去
  cleaned = cleaned.trim();

  return cleaned;
}
