import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import path from "node:path";
import { createLogger } from "../utils/logger.js";

const log = createLogger("mcp-client");

interface MCPConnection {
  name: string;
  client: Client;
  transport: StdioClientTransport;
}

export class MCPClientManager {
  private connections = new Map<string, MCPConnection>();
  private projectRoot: string;

  constructor(projectRoot: string) {
    this.projectRoot = projectRoot;
  }

  /** Connect to all configured MCP servers. Non-fatal on failure. */
  async connectAll(): Promise<void> {
    const servers: Array<{ name: string; scriptPath: string; env: Record<string, string> }> = [
      {
        name: "github",
        scriptPath: path.join(this.projectRoot, "mcp-servers/github/index.ts"),
        env: { GITHUB_TOKEN: process.env["GITHUB_TOKEN"] || "" },
      },
      {
        name: "notion",
        scriptPath: path.join(this.projectRoot, "mcp-servers/notion/index.ts"),
        env: {
          NOTION_TOKEN: process.env["NOTION_TOKEN"] || "",
          NOTION_PARENT_PAGE_ID: process.env["NOTION_PARENT_PAGE_ID"] || "",
        },
      },
    ];

    for (const server of servers) {
      try {
        await this.connect(server.name, server.scriptPath, server.env);
      } catch (error) {
        log.warn(`MCP server "${server.name}" failed to connect: ${error}. Using in-process fallback.`);
      }
    }
  }

  private async connect(name: string, scriptPath: string, env: Record<string, string>): Promise<void> {
    log.info(`Connecting to MCP server: ${name}`);

    const mergedEnv: Record<string, string> = {};
    for (const [k, v] of Object.entries(process.env)) {
      if (v !== undefined) mergedEnv[k] = v;
    }
    Object.assign(mergedEnv, env);

    const transport = new StdioClientTransport({
      command: "npx",
      args: ["tsx", scriptPath],
      env: mergedEnv,
    });

    const client = new Client(
      { name: `molbot-${name}-client`, version: "1.0.0" },
      { capabilities: {} }
    );

    await client.connect(transport);

    const toolsResult = await client.listTools();
    const toolNames = toolsResult.tools.map((t) => t.name);
    log.info(`Connected to ${name} MCP server. Tools: [${toolNames.join(", ")}]`);

    this.connections.set(name, { name, client, transport });
  }

  async callTool(serverName: string, toolName: string, args: Record<string, unknown>): Promise<string> {
    const connection = this.connections.get(serverName);
    if (!connection) throw new Error(`MCP server "${serverName}" is not connected`);

    const result = await connection.client.callTool({ name: toolName, arguments: args });
    const content = result.content as Array<{ type: string; text?: string }>;
    return content
      .filter((c) => c.type === "text" && typeof c.text === "string")
      .map((c) => c.text as string)
      .join("\n");
  }

  async listAllTools(): Promise<Map<string, Array<{ name: string; description: string }>>> {
    const allTools = new Map<string, Array<{ name: string; description: string }>>();
    for (const [name, connection] of this.connections) {
      const result = await connection.client.listTools();
      allTools.set(name, result.tools.map((t) => ({ name: t.name, description: t.description || "" })));
    }
    return allTools;
  }

  isConnected(serverName: string): boolean {
    return this.connections.has(serverName);
  }

  async disconnectAll(): Promise<void> {
    for (const [name, connection] of this.connections) {
      try {
        await connection.transport.close();
        log.info(`Disconnected MCP server: ${name}`);
      } catch (error) {
        log.warn(`Error disconnecting ${name}: ${error}`);
      }
    }
    this.connections.clear();
  }
}
