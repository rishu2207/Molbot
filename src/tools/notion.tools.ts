import { Client } from "@notionhq/client";
import type { BlockObjectRequest } from "@notionhq/client/build/src/api-endpoints.js";
import type OpenAI from "openai";
import { config } from "../utils/config.js";
import { createLogger } from "../utils/logger.js";
import { ToolExecutionError } from "../utils/errors.js";

const log = createLogger("notion-tools");

export interface ToolDefinition {
  definition: OpenAI.Chat.Completions.ChatCompletionTool;
  handler: (args: Record<string, unknown>) => Promise<string>;
}

/** In-process Notion tools (fallback when MCP server is unavailable). */
export function createNotionTools(): ToolDefinition[] {
  const notion = new Client({ auth: config.notion.token });

  return [
    {
      definition: {
        type: "function",
        function: {
          name: "create_notion_page",
          description: "Create a new Notion page with title and formatted content.",
          parameters: {
            type: "object",
            properties: {
              title: { type: "string", description: "The page title" },
              content: { type: "string", description: "Page content. '# ' for headings, '- ' for bullet items." },
            },
            required: ["title", "content"],
          },
        },
      },
      handler: async (args) => {
        const title = args["title"] as string;
        const content = args["content"] as string;

        try {
          const blocks = parseContentToBlocks(content);
          const response = await notion.pages.create({
            parent: { page_id: config.notion.parentPageId },
            properties: { title: { title: [{ text: { content: title } }] } },
            children: blocks,
          });

          const url = "url" in response ? response.url : `https://notion.so/${response.id.replace(/-/g, "")}`;
          log.info(`Created Notion page: "${title}"`);
          return JSON.stringify({ success: true, id: response.id, url, title });
        } catch (error) {
          throw new ToolExecutionError(`Notion page creation failed: ${error}`, "create_notion_page", { cause: error });
        }
      },
    },
  ];
}

function parseContentToBlocks(content: string): BlockObjectRequest[] {
  const lines = content.split("\n");
  const blocks: BlockObjectRequest[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith("### ")) {
      blocks.push({ object: "block", type: "heading_3", heading_3: { rich_text: [{ type: "text", text: { content: trimmed.slice(4) } }] } });
    } else if (trimmed.startsWith("## ")) {
      blocks.push({ object: "block", type: "heading_2", heading_2: { rich_text: [{ type: "text", text: { content: trimmed.slice(3) } }] } });
    } else if (trimmed.startsWith("# ")) {
      blocks.push({ object: "block", type: "heading_1", heading_1: { rich_text: [{ type: "text", text: { content: trimmed.slice(2) } }] } });
    } else if (trimmed.startsWith("- ")) {
      blocks.push({ object: "block", type: "bulleted_list_item", bulleted_list_item: { rich_text: [{ type: "text", text: { content: trimmed.slice(2) } }] } });
    } else {
      blocks.push({ object: "block", type: "paragraph", paragraph: { rich_text: [{ type: "text", text: { content: trimmed } }] } });
    }
  }

  return blocks;
}
