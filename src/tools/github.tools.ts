import { Octokit } from "octokit";
import type OpenAI from "openai";
import { config } from "../utils/config.js";
import { createLogger } from "../utils/logger.js";
import { ToolExecutionError } from "../utils/errors.js";

const log = createLogger("github-tools");

export interface ToolDefinition {
  definition: OpenAI.Chat.Completions.ChatCompletionTool;
  handler: (args: Record<string, unknown>) => Promise<string>;
}

/** In-process GitHub tools (fallback when MCP server is unavailable). */
export function createGitHubTools(): ToolDefinition[] {
  const octokit = new Octokit({ auth: config.github.token });

  return [
    {
      definition: {
        type: "function",
        function: {
          name: "create_github_issue",
          description: "Create a new issue on a GitHub repository.",
          parameters: {
            type: "object",
            properties: {
              owner: { type: "string", description: "Repository owner" },
              repo: { type: "string", description: "Repository name" },
              title: { type: "string", description: "Issue title" },
              body: { type: "string", description: "Issue body (Markdown)" },
              labels: { type: "array", items: { type: "string" }, description: "Labels to apply" },
            },
            required: ["owner", "repo", "title"],
          },
        },
      },
      handler: async (args) => {
        try {
          const { data } = await octokit.rest.issues.create({
            owner: args["owner"] as string, repo: args["repo"] as string,
            title: args["title"] as string, body: (args["body"] as string) || "",
            labels: (args["labels"] as string[]) || [],
          });
          log.info(`Created issue #${data.number} on ${args["owner"]}/${args["repo"]}`);
          return JSON.stringify({ success: true, number: data.number, title: data.title, url: data.html_url });
        } catch (error) {
          throw new ToolExecutionError(`GitHub issue creation failed: ${error}`, "create_github_issue", { cause: error });
        }
      },
    },
    {
      definition: {
        type: "function",
        function: {
          name: "create_github_repo",
          description: "Create a new GitHub repository.",
          parameters: {
            type: "object",
            properties: {
              name: { type: "string", description: "Repository name" },
              description: { type: "string", description: "Short description" },
              is_private: { type: "boolean", description: "Whether the repo is private" },
            },
            required: ["name"],
          },
        },
      },
      handler: async (args) => {
        try {
          const { data } = await octokit.rest.repos.createForAuthenticatedUser({
            name: args["name"] as string, description: (args["description"] as string) || "",
            private: (args["is_private"] as boolean) || false, auto_init: true,
          });
          log.info(`Created repository: ${data.full_name}`);
          return JSON.stringify({ success: true, name: data.full_name, url: data.html_url, clone_url: data.clone_url });
        } catch (error) {
          throw new ToolExecutionError(`GitHub repo creation failed: ${error}`, "create_github_repo", { cause: error });
        }
      },
    },
    {
      definition: {
        type: "function",
        function: {
          name: "list_github_repos",
          description: "List the authenticated user's GitHub repositories.",
          parameters: {
            type: "object",
            properties: { limit: { type: "number", description: "Max repos to return (default: 10)" } },
            required: [],
          },
        },
      },
      handler: async (args) => {
        try {
          const { data } = await octokit.rest.repos.listForAuthenticatedUser({
            sort: "updated", per_page: (args["limit"] as number) || 10, direction: "desc",
          });
          const repos = data.map((r) => ({ name: r.full_name, description: r.description, url: r.html_url, private: r.private, language: r.language }));
          return JSON.stringify({ repos, count: repos.length });
        } catch (error) {
          throw new ToolExecutionError(`GitHub list repos failed: ${error}`, "list_github_repos", { cause: error });
        }
      },
    },
  ];
}
