/**
 * PropertiesService経由で設定値を取得する
 * GASのスクリプトプロパティに以下を設定:
 *   REDMINE_URL, REDMINE_API_KEY,
 *   GEMINI_API_KEY, GCP_PROJECT_ID,
 *   SLACK_BOT_TOKEN, SLACK_SIGNING_SECRET
 */
function getProperty(key: string): string {
  const value = PropertiesService.getScriptProperties().getProperty(key);
  if (!value) {
    throw new Error(`Script property "${key}" is not set`);
  }
  return value;
}

function getRedmineUrl(): string {
  return getProperty("REDMINE_URL").replace(/\/$/, "");
}

function getRedmineApiKey(): string {
  return getProperty("REDMINE_API_KEY");
}

function getGeminiApiKey(): string {
  return getProperty("GEMINI_API_KEY");
}

function getGcpProjectId(): string {
  return getProperty("GCP_PROJECT_ID");
}

function getSlackSigningSecret(): string {
  return getProperty("SLACK_SIGNING_SECRET");
}
