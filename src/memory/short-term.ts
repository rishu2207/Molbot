import { createLogger } from "../utils/logger.js";

const log = createLogger("short-term");

interface ConversationMessage {
  role: "user" | "assistant";
  content: string;
  timestamp: number;
}

const MAX_WINDOW_SIZE = 20;

export class ShortTermMemory {
  private conversations = new Map<string, ConversationMessage[]>();

  /** Add a user or assistant message to the conversation window. */
  addMessage(userId: string, role: "user" | "assistant", content: string): void {
    if (!this.conversations.has(userId)) {
      this.conversations.set(userId, []);
    }

    const history = this.conversations.get(userId)!;
    history.push({ role, content, timestamp: Date.now() });

    if (history.length > MAX_WINDOW_SIZE) {
      history.splice(0, history.length - MAX_WINDOW_SIZE);
    }
  }

  /** Get the conversation history for a user. */
  getHistory(userId: string): ConversationMessage[] {
    return this.conversations.get(userId) || [];
  }

  /** Clear a user's conversation history. */
  clearHistory(userId: string): void {
    this.conversations.delete(userId);
    log.debug(`Cleared history for ${userId}`);
  }

  /** Clear all conversations. */
  clearAll(): void {
    this.conversations.clear();
    log.debug("Cleared all conversation histories");
  }
}
