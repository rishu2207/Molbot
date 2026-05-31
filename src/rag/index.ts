import type { WebClient } from "@slack/web-api";
import { ChromaClient } from "chromadb";
import { RAGIndexer } from "./indexer.js";
import { RAGRetriever } from "./retriever.js";
import { config } from "../utils/config.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("rag");

const RAG_KEYWORDS = [
  "summarize", "summary", "recap", "what happened",
  "catch me up", "what did", "discussed", "talking about",
  "channel history", "past messages",
];

export class RAGManager {
  private indexer: RAGIndexer;
  private retriever: RAGRetriever | null = null;
  private _isReady = false;

  constructor() {
    this.indexer = new RAGIndexer();
  }

  get isReady(): boolean {
    return this._isReady;
  }

  async initialize(slackClient: WebClient): Promise<void> {
    const chromaClient = new ChromaClient({ path: config.chroma.url });
    const collection = await chromaClient.getOrCreateCollection({
      name: config.chroma.collection,
    });

    this.retriever = new RAGRetriever(collection);
    this._isReady = true;

    log.info("RAG system initialized");
    await this.indexAllChannels(slackClient);
  }

  /** Check whether the query would benefit from RAG retrieval. */
  shouldUseRAG(query: string): boolean {
    const lower = query.toLowerCase();
    return RAG_KEYWORDS.some((kw) => lower.includes(kw)) ||
      /\b#\w+/.test(query);
  }

  /** Query the knowledge base. */
  async query(queryText: string, topK?: number): Promise<string> {
    if (!this.retriever) return "";
    return this.retriever.query(queryText, topK);
  }

  /** Re-index all channels. */
  async indexAllChannels(slackClient: WebClient): Promise<void> {
    if (!this._isReady) return;

    const chromaClient = new ChromaClient({ path: config.chroma.url });
    const collection = await chromaClient.getOrCreateCollection({
      name: config.chroma.collection,
    });

    await this.indexer.indexAllChannels(slackClient, collection);
    log.info("Channel re-indexing complete");
  }
}
