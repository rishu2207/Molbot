import { config } from "./utils/config.js";
import { createLogger, setLogLevel } from "./utils/logger.js";
import { MemoryManager } from "./memory/index.js";
import { RAGManager } from "./rag/index.js";
import { MCPClientManager } from "./tools/mcp-client.js";
import { ToolRegistry } from "./tools/index.js";
import { Agent } from "./agent/index.js";
import { app, slackClient } from "./app.js";
import { registerMessageHandlers } from "./handlers/message.handler.js";

const log = createLogger("boot");

async function boot(): Promise<void> {
  log.info("Molbot starting up...");
  setLogLevel(config.app.logLevel);

  // Memory
  const memory = new MemoryManager(config.app.rootDir);
  await memory.initialize();

  // RAG (non-critical)
  const rag = new RAGManager();
  try {
    await rag.initialize(slackClient);
  } catch (error) {
    log.warn(`RAG initialization failed: ${error}. Continuing without RAG.`);
  }

  // MCP Servers (non-critical)
  const mcpClient = new MCPClientManager(config.app.rootDir);
  try {
    await mcpClient.connectAll();
  } catch (error) {
    log.warn(`MCP initialization failed: ${error}. Using in-process fallbacks.`);
  }

  // Tools & Agent
  const tools = new ToolRegistry(slackClient, mcpClient);
  const agent = new Agent(memory, rag, tools);

  // Slack
  registerMessageHandlers(app, agent);
  await app.start();
  log.info("Slack app started (Socket Mode)");

  // Heartbeat tasks
  if (rag.isReady) {
    memory.heartbeat.register("rag-reindex", "0 */2 * * *", async () => {
      await rag.indexAllChannels(slackClient);
    });
  }

  memory.heartbeat.register("health-check", "*/30 * * * *", async () => {
    await memory.longTerm.appendToDaily("Heartbeat: system healthy");
  });

  log.info("Molbot is ready.");

  // Graceful shutdown
  const shutdown = async (signal: string) => {
    log.info(`${signal} received. Shutting down...`);
    memory.shutdown();
    await mcpClient.disconnectAll();
    process.exit(0);
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

boot().catch((error) => {
  console.error("Fatal error during startup:", error);
  process.exit(1);
});
