import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { Client } from "@notionhq/client";
import type { BlockObjectRequest } from "@notionhq/client/build/src/api-endpoints.js";

const notion = new Client({ auth: process.env["NOTION_TOKEN"] });
const PARENT_PAGE_ID = process.env["NOTION_PARENT_PAGE_ID"] || "";

const server = new McpServer({
  name: "molbot-notion",
  version: "1.0.0",
});

server.tool(
  "create_page",
  "Create a new Notion page with markdown-like content",
  {
    title: z.string().describe("The page title"),
    content: z.string().describe(
      "Page content. '# ' for headings, '- ' for bullet items, plain text for paragraphs."
    ),
    parentPageId: z.string().optional().describe("Override the default parent page ID"),
  },
  async ({ title, content, parentPageId }) => {
    try {
      const parent = parentPageId || PARENT_PAGE_ID;
      if (!parent) {
        return {
          content: [
            { type: "text" as const, text: "Error: No parent page ID configured." },
          ],
          isError: true,
        };
      }

      const blocks = parseContentToBlocks(content);

      const response = await notion.pages.create({
        parent: { page_id: parent },
        properties: {
          title: { title: [{ text: { content: title } }] },
        },
        children: blocks,
      });

      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify({
              success: true,
              id: response.id,
              url: "url" in response ? response.url : `https://notion.so/${response.id.replace(/-/g, "")}`,
              title,
            }, null, 2),
          },
        ],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: "text" as const, text: `Error: ${message}` }],
        isError: true,
      };
    }
  }
);

server.tool(
  "search_pages",
  "Search for existing Notion pages by title",
  {
    query: z.string().describe("Search query"),
    limit: z.number().optional().default(5).describe("Max results"),
  },
  async ({ query, limit }) => {
    try {
      const response = await notion.search({
        query,
        filter: { property: "object", value: "page" },
        page_size: limit,
      });

      const pages = response.results.map((page) => {
        if (!("properties" in page)) {
          return { id: page.id, title: "Unknown", url: "" };
        }

        let title = "Untitled";
        for (const prop of Object.values(page.properties)) {
          if (prop.type === "title" && prop.title.length > 0) {
            title = prop.title.map((t: { plain_text: string }) => t.plain_text).join("");
            break;
          }
        }

        return {
          id: page.id,
          title,
          url: "url" in page ? page.url : "",
          last_edited: "last_edited_time" in page ? page.last_edited_time : "",
        };
      });

      return {
        content: [
          { type: "text" as const, text: JSON.stringify(pages, null, 2) },
        ],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: "text" as const, text: `Error: ${message}` }],
        isError: true,
      };
    }
  }
);

function parseContentToBlocks(content: string): BlockObjectRequest[] {
  const lines = content.split("\n");
  const blocks: BlockObjectRequest[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith("### ")) {
      blocks.push({
        object: "block", type: "heading_3",
        heading_3: { rich_text: [{ type: "text", text: { content: trimmed.slice(4) } }] },
      });
    } else if (trimmed.startsWith("## ")) {
      blocks.push({
        object: "block", type: "heading_2",
        heading_2: { rich_text: [{ type: "text", text: { content: trimmed.slice(3) } }] },
      });
    } else if (trimmed.startsWith("# ")) {
      blocks.push({
        object: "block", type: "heading_1",
        heading_1: { rich_text: [{ type: "text", text: { content: trimmed.slice(2) } }] },
      });
    } else if (trimmed.startsWith("- ")) {
      blocks.push({
        object: "block", type: "bulleted_list_item",
        bulleted_list_item: { rich_text: [{ type: "text", text: { content: trimmed.slice(2) } }] },
      });
    } else {
      blocks.push({
        object: "block", type: "paragraph",
        paragraph: { rich_text: [{ type: "text", text: { content: trimmed } }] },
      });
    }
  }

  return blocks;
}

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  console.error("Fatal: Notion MCP server failed:", error);
  process.exit(1);
});
