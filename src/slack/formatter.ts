/**
 * Slack Block Kit でリッチなメッセージを構築する
 */
export function formatAnswerBlocks(
  question: string,
  answer: string,
  sources: Array<{ title: string; url: string; sourceType: string }>
): object {
  const sourceLinks = sources
    .map(
      (s) =>
        `• <${s.url}|${s.title}> (${s.sourceType === "wiki" ? "Wiki" : s.sourceType === "news" ? "ニュース" : "チケット"})`
    )
    .join("\n");

  return {
    response_type: "in_channel",
    blocks: [
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: `*Q: ${question}*`,
        },
      },
      { type: "divider" },
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: answer,
        },
      },
      { type: "divider" },
      {
        type: "context",
        elements: [
          {
            type: "mrkdwn",
            text: `*参照元:*\n${sourceLinks}`,
          },
        ],
      },
    ],
  };
}
