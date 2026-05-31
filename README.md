<div align="center">

# Molbot

**AI-Powered Slack Workspace Assistant**

[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-20+-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Slack](https://img.shields.io/badge/Slack-Bolt_4.x-4A154B?logo=slack&logoColor=white)](https://slack.dev/bolt-js/)
[![OpenAI](https://img.shields.io/badge/OpenAI-GPT--4o-412991?logo=openai&logoColor=white)](https://openai.com/)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

Molbot is an intelligent Slack assistant that leverages an agentic AI system with RAG retrieval, MCP tool servers, and persistent multi-layered memory to help teams stay on top of their workspace.

</div>

---

## Overview

Molbot connects to your Slack workspace and acts as a personal assistant — summarizing channels, scheduling messages, creating GitHub issues from conversations, and organizing knowledge into Notion pages. It remembers user preferences across sessions and uses semantic search over message history to provide contextual, accurate responses.

## Key Features

| Feature | Description |
|---------|-------------|
| **Channel Summaries** | Summarize any channel's recent activity and draft replies |
| **Scheduled Messages** | Schedule reminders, recurring posts, and timed notifications |
| **GitHub Integration** | Create repositories and issues directly from Slack conversations |
| **Notion Integration** | Generate structured Notion pages from channel discussions |
| **Persistent Memory** | Retains user preferences, decisions, and context across sessions |
| **RAG Knowledge Base** | Semantic search over Slack message history via ChromaDB |

## Architecture

```
                         ┌──────────────────┐
                         │   Slack (DM /     │
                         │   @mention)       │
                         └────────┬─────────┘
                                  │
                         ┌────────▼─────────┐
                         │  Message Handler  │
                         └────────┬─────────┘
                                  │
                    ┌─────────────▼─────────────┐
                    │     Agent Orchestrator     │
                    │  (Plan → LLM → Execute)   │
                    └──┬──────────┬──────────┬──┘
                       │          │          │
              ┌────────▼───┐ ┌───▼────┐ ┌───▼────────┐
              │   Memory   │ │  RAG   │ │   Tools    │
              │            │ │        │ │            │
              │ Short-term │ │ChromaDB│ │ Slack (5)  │
              │ Long-term  │ │OpenAI  │ │ GitHub (3) │
              │ Heartbeat  │ │Embed   │ │ Notion (1) │
              └────────────┘ └────────┘ └──────┬─────┘
                                               │
                                        ┌──────▼──────┐
                                        │ MCP Servers  │
                                        │ (stdio)      │
                                        └─────────────┘
```

## Project Structure

```
├── src/
│   ├── index.ts                  Entry point & boot sequence
│   ├── app.ts                    Slack Bolt configuration
│   ├── agent/
│   │   ├── index.ts              Agent orchestrator (agentic loop)
│   │   ├── planner.ts            Prompt assembly
│   │   ├── executor.ts           Tool call execution
│   │   └── prompts.ts            System prompt builder
│   ├── memory/
│   │   ├── index.ts              Memory manager facade
│   │   ├── short-term.ts         In-memory conversation window
│   │   ├── long-term.ts          File-backed persistent memory
│   │   └── heartbeat.ts          Cron-driven periodic tasks
│   ├── rag/
│   │   ├── index.ts              RAG manager
│   │   ├── indexer.ts            Message chunking & embedding
│   │   └── retriever.ts          Semantic search
│   ├── tools/
│   │   ├── index.ts              Unified tool registry
│   │   ├── mcp-client.ts         MCP server process manager
│   │   ├── slack.tools.ts        Slack API tools
│   │   ├── github.tools.ts       GitHub tools (in-process fallback)
│   │   └── notion.tools.ts       Notion tools (in-process fallback)
│   ├── handlers/
│   │   └── message.handler.ts    Slack event handlers
│   └── utils/
│       ├── config.ts             Typed configuration
│       ├── logger.ts             Structured logging
│       └── errors.ts             Error hierarchy
├── mcp-servers/
│   ├── github/index.ts           GitHub MCP server
│   └── notion/index.ts           Notion MCP server
├── memory/                       File-backed memory store
├── scripts/
│   └── seed-rag.ts               Bulk-index channels into ChromaDB
├── package.json
├── tsconfig.json
└── .env.example
```

## Getting Started

### Prerequisites

- **Node.js** 20 or higher
- **Docker** *(optional, for ChromaDB)*

### Installation

```bash
git clone https://github.com/your-org/molbot.git
cd molbot
npm install
```

### Slack App Setup

1. Go to **[api.slack.com/apps](https://api.slack.com/apps)** → Create New App → From Scratch
2. Enable **Socket Mode** under Settings → Socket Mode
   - Generate an App-Level Token with `connections:write` scope
3. Add the following **Bot Token Scopes** under OAuth & Permissions:

   ```
   app_mentions:read    channels:history    channels:read
   chat:write           chat:write.public   groups:history
   groups:read          im:history          im:read
   im:write             users:read
   ```

4. **Install to Workspace** and copy the Bot Token (`xoxb-...`)
5. Under **Event Subscriptions**, subscribe to:
   - `message.im`
   - `app_mention`

### Configuration

```bash
cp .env.example .env
```

Edit `.env` with your credentials:

```env
# Required
SLACK_BOT_TOKEN=xoxb-...
SLACK_APP_TOKEN=xapp-...
OPENAI_API_KEY=sk-...

# Optional
GITHUB_TOKEN=ghp_...
NOTION_TOKEN=ntn_...
NOTION_PARENT_PAGE_ID=...
CHROMA_URL=http://localhost:8000
LOG_LEVEL=info
```

### Running

```bash
# Development (hot reload)
npm run dev

# Production
npm run build
npm start
```

### RAG Setup *(optional)*

Start ChromaDB and seed the knowledge base:

```bash
docker run -d -p 8000:8000 chromadb/chroma
npm run seed-rag
```

The heartbeat system automatically re-indexes channels every 2 hours.

## Environment Variables

| Variable | Required | Default | Description |
|----------|:--------:|---------|-------------|
| `SLACK_BOT_TOKEN` | ✓ | — | Bot user OAuth token |
| `SLACK_APP_TOKEN` | ✓ | — | App-level token for Socket Mode |
| `OPENAI_API_KEY` | ✓ | — | OpenAI API key |
| `OPENAI_MODEL` | | `gpt-4o` | LLM model |
| `OPENAI_EMBEDDING_MODEL` | | `text-embedding-3-small` | Embedding model |
| `GITHUB_TOKEN` | | — | GitHub personal access token |
| `NOTION_TOKEN` | | — | Notion integration token |
| `NOTION_PARENT_PAGE_ID` | | — | Default parent page for created pages |
| `CHROMA_URL` | | `http://localhost:8000` | ChromaDB instance URL |
| `CHROMA_COLLECTION` | | `slack-messages` | ChromaDB collection name |
| `LOG_LEVEL` | | `info` | Logging level (`debug`, `info`, `warn`, `error`) |

## Tool Reference

### Slack Tools *(in-process)*

| Tool | Description |
|------|-------------|
| `get_channel_messages` | Fetch messages from a channel with time range filter |
| `send_message` | Post a message to a channel or DM |
| `schedule_message` | Schedule a message for future delivery |
| `list_channels` | List channels the bot is a member of |
| `get_channel_info` | Get channel metadata (topic, purpose, member count) |

### GitHub Tools *(MCP with in-process fallback)*

| Tool | Description |
|------|-------------|
| `create_github_issue` | Create an issue on a repository |
| `create_github_repo` | Create a new repository |
| `list_github_repos` | List the authenticated user's repositories |

### Notion Tools *(MCP with in-process fallback)*

| Tool | Description |
|------|-------------|
| `create_notion_page` | Create a page with formatted content |

## Tech Stack

| Component | Technology |
|-----------|------------|
| Runtime | Node.js 20+ |
| Language | TypeScript 5.7+ |
| Slack SDK | @slack/bolt 4.x |
| LLM | OpenAI GPT-4o |
| Embeddings | text-embedding-3-small |
| Vector Store | ChromaDB |
| MCP | @modelcontextprotocol/sdk 1.29+ |
| GitHub | Octokit 4.x |
| Notion | @notionhq/client 2.x |
| Scheduling | node-cron 3.x |
| Logging | Winston 3.x |

## License

This project is licensed under the [MIT License](LICENSE).
