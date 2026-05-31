import dotenv from "dotenv";
import path from "node:path";

dotenv.config();

function required(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function optional(key: string, fallback: string): string {
  return process.env[key] || fallback;
}

export const config = {
  slack: {
    botToken: required("SLACK_BOT_TOKEN"),
    appToken: required("SLACK_APP_TOKEN"),
    signingSecret: optional("SLACK_SIGNING_SECRET", ""),
  },
  openai: {
    apiKey: required("OPENAI_API_KEY"),
    model: optional("OPENAI_MODEL", "gpt-4o"),
    embeddingModel: optional("OPENAI_EMBEDDING_MODEL", "text-embedding-3-small"),
  },
  github: {
    token: optional("GITHUB_TOKEN", ""),
  },
  notion: {
    token: optional("NOTION_TOKEN", ""),
    parentPageId: optional("NOTION_PARENT_PAGE_ID", ""),
  },
  chroma: {
    url: optional("CHROMA_URL", "http://localhost:8000"),
    collection: optional("CHROMA_COLLECTION", "slack-messages"),
  },
  app: {
    logLevel: optional("LOG_LEVEL", "info"),
    rootDir: path.resolve(process.cwd()),
  },
} as const;
