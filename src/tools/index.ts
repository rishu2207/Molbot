import type { WebClient } from "@slack/web-api";
import type OpenAI from "openai";
import { createLogger } from "../utils/logger.js";
import { ToolExecutionError } from "../utils/errors.js";
import { createSlackTools } from "./slack.tools.js";
import { createGitHubTools } from "./github.tools.js";
import { createNotionTools } from "./notion.tools.js";
import { MCPClientManager } from "./mcp-client.js";

const log = createLogger("tools");

interface RegisteredTool {
  definition: OpenAI.Chat.Completions.ChatCompletionTool;
  handler: (args: Record<string, unknown>) => Promise<string>;
  source: "slack" | "github" | "notion" | "mcp";
}

/** Unified tool registry. Routes calls to MCP servers or in-process handlers. */
export class ToolRegistry {
  private tools = new Map<string, RegisteredTool>();
  private mcpClient: MCPClientManager;

  constructor(slackClient: WebClient, mcpClient: MCPClientManager) {
    this.mcpClient = mcpClient;
    this.registerAllTools(slackClient);
  }

  private registerAllTools(slackClient: WebClient): void {
    for (const tool of createSlackTools(slackClient)) {
      this.tools.set(tool.definition.function.name, { ...tool, source: "slack" });
    }
    for (const tool of createGitHubTools()) {
      this.tools.set(tool.definition.function.name, { ...tool, source: "github" });
    }
    for (const tool of createNotionTools()) {
      this.tools.set(tool.definition.function.name, { ...tool, source: "notion" });
    }
    log.info(`Registered ${this.tools.size} tools: [${[...this.tools.keys()].join(", ")}]`);
  }

  getAllDefinitions(): OpenAI.Chat.Completions.ChatCompletionTool[] {
    return [...this.tools.values()].map((t) => t.definition);
  }

  async executeTool(name: string, args: Record<string, unknown>): Promise<string> {
    const tool = this.tools.get(name);
    if (!tool) throw new ToolExecutionError(`Unknown tool: ${name}`, name);

    log.info(`Executing tool: ${name}`, { source: tool.source });

    try {
      if (tool.source === "github" && this.mcpClient.isConnected("github")) {
        return await this.mcpClient.callTool("github", this.mapToMCPToolName(name), args);
      }
      if (tool.source === "notion" && this.mcpClient.isConnected("notion")) {
        return await this.mcpClient.callTool("notion", this.mapToMCPToolName(name), args);
      }
      return await tool.handler(args);
    } catch (error) {
      if (error instanceof ToolExecutionError) throw error;
      throw new ToolExecutionError(`Tool "${name}" failed: ${error}`, name, { cause: error });
    }
  }

  private mapToMCPToolName(inProcessName: string): string {
    const mapping: Record<string, string> = {
      create_github_issue: "create_issue",
      create_github_repo: "create_repo",
      list_github_repos: "list_repos",
      create_notion_page: "create_page",
    };
    return mapping[inProcessName] || inProcessName;
  }

  getSummary(): Array<{ name: string; source: string; description: string }> {
    return [...this.tools.entries()].map(([name, tool]) => ({
      name, source: tool.source, description: tool.definition.function.description || "",
    }));
  }
}
