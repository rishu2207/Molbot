import { config } from "../src/utils/config.js";
import { createLogger } from "../src/utils/logger.js";
import { RAGManager } from "../src/rag/index.js";
import { WebClient } from "@slack/web-api";

const log = createLogger("seed-rag");

async function main(): Promise<void> {
  log.info("Starting RAG knowledge base seeding...");

  const slackClient = new WebClient(config.slack.botToken);
  const rag = new RAGManager();
  await rag.initialize(slackClient);
  await rag.indexAllChannels(slackClient);

  log.info("RAG seeding complete.");
  process.exit(0);
}

main().catch((error) => {
  console.error("RAG seeding failed:", error);
  process.exit(1);
});
