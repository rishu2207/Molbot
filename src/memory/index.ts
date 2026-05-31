import { ShortTermMemory } from "./short-term.js";
import { LongTermMemory } from "./long-term.js";
import { HeartbeatManager } from "./heartbeat.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("memory");

export interface MemoryContext {
  conversationHistory: Array<{ role: "user" | "assistant"; content: string }>;
  longTermMemory: string;
  userProfile: string;
  soul: string;
  todayLog: string;
}

export class MemoryManager {
  public readonly shortTerm: ShortTermMemory;
  public readonly longTerm: LongTermMemory;
  public readonly heartbeat: HeartbeatManager;

  constructor(projectRoot: string) {
    this.shortTerm = new ShortTermMemory();
    this.longTerm = new LongTermMemory(projectRoot);
    this.heartbeat = new HeartbeatManager(projectRoot);
  }

  async initialize(): Promise<void> {
    await this.longTerm.initialize();
    await this.heartbeat.initialize();
    log.info("Memory system initialized");
  }

  /** Build the full memory context for the agent. */
  async buildContext(userId: string): Promise<MemoryContext> {
    const [longTermMemory, userProfile, soul, todayLog] = await Promise.all([
      this.longTerm.readMemory(),
      this.longTerm.readUserProfile(),
      this.longTerm.readSoul(),
      this.longTerm.readTodayLog(),
    ]);

    const history = this.shortTerm.getHistory(userId);

    return {
      conversationHistory: history.map((m) => ({
        role: m.role,
        content: m.content,
      })),
      longTermMemory,
      userProfile,
      soul,
      todayLog,
    };
  }

  /** Record a user/assistant interaction into both short-term and daily log. */
  async recordInteraction(
    userId: string,
    userMessage: string,
    assistantResponse: string
  ): Promise<void> {
    this.shortTerm.addMessage(userId, "user", userMessage);
    this.shortTerm.addMessage(userId, "assistant", assistantResponse);
    await this.longTerm.appendToDaily(
      `[${userId}] Q: ${userMessage.substring(0, 100)} | A: ${assistantResponse.substring(0, 100)}`
    );
  }

  shutdown(): void {
    this.heartbeat.stopAll();
    this.shortTerm.clearAll();
    log.info("Memory system shut down");
  }
}
