import type { WebClient } from "@slack/web-api";
import OpenAI from "openai";
import { ChromaClient, Collection } from "chromadb";
import { config } from "../utils/config.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("rag-indexer");

const CHUNK_TIME_WINDOW_MS = 5 * 60 * 1000; // 5-minute grouping window

interface SlackMessage {
  user?: string;
  text?: string;
  ts?: string;
  type?: string;
  subtype?: string;
}

interface MessageChunk {
  id: string;
  text: string;
  channelId: string;
  channelName: string;
  startTs: string;
  endTs: string;
  messageCount: number;
}

export class RAGIndexer {
  private openai: OpenAI;

  constructor() {
    this.openai = new OpenAI({ apiKey: config.openai.apiKey });
  }

  /** Index all channels the bot is a member of. */
  async indexAllChannels(
    client: WebClient,
    collection: Collection
  ): Promise<void> {
    const result = await client.conversations.list({
      types: "public_channel,private_channel",
      exclude_archived: true,
    });

    const channels = (result.channels || []).filter((ch) => ch.is_member);
    log.info(`Indexing ${channels.length} channels`);

    for (const channel of channels) {
      if (!channel.id || !channel.name) continue;
      try {
        await this.indexChannel(client, collection, channel.id, channel.name);
      } catch (error) {
        log.warn(`Failed to index #${channel.name}: ${error}`);
      }
    }
  }

  /** Index a single channel's recent messages. */
  async indexChannel(
    client: WebClient,
    collection: Collection,
    channelId: string,
    channelName: string
  ): Promise<void> {
    const oldest = String(Math.floor(Date.now() / 1000) - 7 * 24 * 3600);

    const result = await client.conversations.history({
      channel: channelId,
      oldest,
      limit: 200,
      inclusive: true,
    });

    const messages = (result.messages || []).filter(
      (m) => m.type === "message" && !m.subtype && m.text
    ) as SlackMessage[];

    if (messages.length === 0) return;

    const chunks = this.chunkMessages(messages, channelId, channelName);
    log.info(`#${channelName}: ${messages.length} messages -> ${chunks.length} chunks`);

    await this.embedAndStore(collection, chunks);
  }

  /** Group messages by time proximity into chunks. */
  private chunkMessages(
    messages: SlackMessage[],
    channelId: string,
    channelName: string
  ): MessageChunk[] {
    const sorted = [...messages].sort(
      (a, b) => parseFloat(a.ts || "0") - parseFloat(b.ts || "0")
    );

    const chunks: MessageChunk[] = [];
    let currentChunk: SlackMessage[] = [];
    let chunkStartTs = "";

    for (const msg of sorted) {
      if (currentChunk.length === 0) {
        currentChunk.push(msg);
        chunkStartTs = msg.ts || "";
        continue;
      }

      const lastTs = parseFloat(currentChunk[currentChunk.length - 1]!.ts || "0");
      const currentTs = parseFloat(msg.ts || "0");

      if ((currentTs - lastTs) * 1000 > CHUNK_TIME_WINDOW_MS) {
        chunks.push(
          this.buildChunk(currentChunk, channelId, channelName, chunkStartTs)
        );
        currentChunk = [msg];
        chunkStartTs = msg.ts || "";
      } else {
        currentChunk.push(msg);
      }
    }

    if (currentChunk.length > 0) {
      chunks.push(
        this.buildChunk(currentChunk, channelId, channelName, chunkStartTs)
      );
    }

    return chunks;
  }

  private buildChunk(
    messages: SlackMessage[],
    channelId: string,
    channelName: string,
    startTs: string
  ): MessageChunk {
    const text = messages.map((m) => `${m.user}: ${m.text}`).join("\n");
    const endTs = messages[messages.length - 1]!.ts || startTs;

    return {
      id: `${channelId}-${startTs}`,
      text,
      channelId,
      channelName,
      startTs,
      endTs,
      messageCount: messages.length,
    };
  }

  /** Embed chunks and upsert into ChromaDB. */
  private async embedAndStore(
    collection: Collection,
    chunks: MessageChunk[]
  ): Promise<void> {
    const batchSize = 10;

    for (let i = 0; i < chunks.length; i += batchSize) {
      const batch = chunks.slice(i, i + batchSize);
      const texts = batch.map((c) => c.text);

      const embeddingResponse = await this.openai.embeddings.create({
        model: config.openai.embeddingModel,
        input: texts,
      });

      const embeddings = embeddingResponse.data.map((d) => d.embedding);

      await collection.upsert({
        ids: batch.map((c) => c.id),
        embeddings,
        documents: texts,
        metadatas: batch.map((c) => ({
          channelId: c.channelId,
          channelName: c.channelName,
          startTs: c.startTs,
          endTs: c.endTs,
          messageCount: String(c.messageCount),
        })),
      });
    }
  }
}
