import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { Octokit } from "octokit";

const octokit = new Octokit({ auth: process.env["GITHUB_TOKEN"] });

const server = new McpServer({
  name: "molbot-github",
  version: "1.0.0",
});

server.tool(
  "create_issue",
  "Create a new issue on a GitHub repository",
  {
    owner: z.string().describe("Repository owner"),
    repo: z.string().describe("Repository name"),
    title: z.string().describe("Issue title"),
    body: z.string().optional().describe("Issue body (Markdown)"),
    labels: z.array(z.string()).optional().describe("Labels to apply"),
  },
  async ({ owner, repo, title, body, labels }) => {
    try {
      const { data } = await octokit.rest.issues.create({
        owner,
        repo,
        title,
        body: body || "",
        labels: labels || [],
      });

      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify({
              success: true,
              number: data.number,
              title: data.title,
              url: data.html_url,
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
  "create_repo",
  "Create a new GitHub repository",
  {
    name: z.string().describe("Repository name"),
    description: z.string().optional().describe("Short description"),
    isPrivate: z.boolean().optional().default(false).describe("Private repo"),
  },
  async ({ name, description, isPrivate }) => {
    try {
      const { data } = await octokit.rest.repos.createForAuthenticatedUser({
        name,
        description: description || "",
        private: isPrivate,
        auto_init: true,
      });

      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify({
              success: true,
              name: data.full_name,
              url: data.html_url,
              clone_url: data.clone_url,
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
  "list_repos",
  "List the authenticated user's repositories",
  {
    limit: z.number().optional().default(10).describe("Max repos to return"),
  },
  async ({ limit }) => {
    try {
      const { data } = await octokit.rest.repos.listForAuthenticatedUser({
        sort: "updated",
        per_page: limit,
        direction: "desc",
      });

      const repos = data.map((r) => ({
        name: r.full_name,
        description: r.description,
        url: r.html_url,
        private: r.private,
        language: r.language,
      }));

      return {
        content: [
          { type: "text" as const, text: JSON.stringify(repos, null, 2) },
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

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  console.error("Fatal: GitHub MCP server failed:", error);
  process.exit(1);
});
