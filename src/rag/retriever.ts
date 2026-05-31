import OpenAI from "openai";
import type { Collection } from "chromadb";
import { config } from "../utils/config.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("rag-retriever");

const DEFAULT_TOP_K = 5;

export class RAGRetriever {
  private openai: OpenAI;
  private collection: Collection;

  constructor(collection: Collection) {
    this.openai = new OpenAI({ apiKey: config.openai.apiKey });
    this.collection = collection;
  }

  /** Retrieve relevant chunks for a query. */
  async query(queryText: string, topK: number = DEFAULT_TOP_K): Promise<string> {
    try {
      const embeddingResponse = await this.openai.embeddings.create({
        model: config.openai.embeddingModel,
        input: queryText,
      });

      const queryEmbedding = embeddingResponse.data[0]!.embedding;

      const results = await this.collection.query({
        queryEmbeddings: [queryEmbedding],
        nResults: topK,
      });

      if (!results.documents?.[0]?.length) {
        log.debug("No relevant chunks found");
        return "";
      }

      const formattedResults = results.documents[0]
        .map((doc, i) => {
          const meta = results.metadatas?.[0]?.[i];
          const channel = meta?.channelName || "unknown";
          return `[#${channel}]\n${doc}`;
        })
        .join("\n---\n");

      log.debug(`Retrieved ${results.documents[0].length} chunks`);
      return formattedResults;
    } catch (error) {
      log.error("Retrieval failed:", { error });
      return "";
    }
  }
}
