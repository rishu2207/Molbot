# Environment & Integration Reference

This file documents the runtime integrations, transport details, and operational notes
for the agent's tool ecosystem. It is referenced by the agent for operational awareness
and is updated when integrations change.

---

## Integrations

| Service | Transport | Library | Failure Mode |
|---------|-----------|---------|--------------|
| Slack | Socket Mode (in-process) | @slack/bolt 4.x | Fatal — bot cannot start |
| GitHub | MCP server (stdio child process) | Octokit 4.x | Graceful — falls back to in-process |
| Notion | MCP server (stdio child process) | @notionhq/client 2.x | Graceful — falls back to in-process |
| RAG / Embeddings | HTTP to ChromaDB + OpenAI API | chromadb, openai | Graceful — agent works without RAG |
| LLM | OpenAI API | openai | Fatal — agent cannot respond |

## MCP Server Details

| Server | Script Path | Required Env Vars |
|--------|-------------|-------------------|
| GitHub | `mcp-servers/github/index.ts` | `GITHUB_TOKEN` |
| Notion | `mcp-servers/notion/index.ts` | `NOTION_TOKEN`, `NOTION_PARENT_PAGE_ID` |

## Heartbeat Tasks

| Task | Schedule | Purpose |
|------|----------|---------|
| RAG re-index | Every 2 hours | Re-index all joined channels into ChromaDB |
| Health check | Every 30 minutes | Write heartbeat entry to daily log |

## Operational Notes

_Runtime-specific observations, known issues, and workarounds._
