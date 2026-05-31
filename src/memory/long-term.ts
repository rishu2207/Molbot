import fs from "node:fs/promises";
import path from "node:path";
import { createLogger } from "../utils/logger.js";

const log = createLogger("long-term");

export class LongTermMemory {
  private memoryDir: string;
  private dailyDir: string;

  constructor(projectRoot: string) {
    this.memoryDir = path.join(projectRoot, "memory");
    this.dailyDir = path.join(this.memoryDir, "daily");
  }

  async initialize(): Promise<void> {
    await fs.mkdir(this.dailyDir, { recursive: true });
  }

  /** Read MEMORY.md (curated long-term memories). */
  async readMemory(): Promise<string> {
    return this.readFileOrEmpty(path.join(this.memoryDir, "MEMORY.md"));
  }

  /** Read USER.md (user preferences). */
  async readUserProfile(): Promise<string> {
    return this.readFileOrEmpty(path.join(this.memoryDir, "USER.md"));
  }

  /** Read SOUL.md (personality rules). */
  async readSoul(): Promise<string> {
    return this.readFileOrEmpty(path.join(this.memoryDir, "SOUL.md"));
  }

  /** Read TOOLS.md (environment notes). */
  async readTools(): Promise<string> {
    return this.readFileOrEmpty(path.join(this.memoryDir, "TOOLS.md"));
  }

  /** Read today's daily log. */
  async readTodayLog(): Promise<string> {
    const todayFile = this.getDailyFilePath();
    return this.readFileOrEmpty(todayFile);
  }

  /** Append an entry to today's daily log. */
  async appendToDaily(entry: string): Promise<void> {
    const todayFile = this.getDailyFilePath();
    const timestamp = new Date().toISOString();
    const line = `- [${timestamp}] ${entry}\n`;

    try {
      await fs.appendFile(todayFile, line, "utf-8");
    } catch (error) {
      log.warn(`Failed to append to daily log: ${error}`);
    }
  }

  /** Append a curated entry to MEMORY.md. */
  async appendToMemory(entry: string): Promise<void> {
    const memoryFile = path.join(this.memoryDir, "MEMORY.md");
    const timestamp = new Date().toISOString().split("T")[0];
    const line = `\n- ${timestamp}: ${entry}`;

    try {
      await fs.appendFile(memoryFile, line, "utf-8");
      log.info(`Appended to MEMORY.md: "${entry.substring(0, 50)}..."`);
    } catch (error) {
      log.warn(`Failed to append to MEMORY.md: ${error}`);
    }
  }

  private getDailyFilePath(): string {
    const date = new Date().toISOString().split("T")[0];
    return path.join(this.dailyDir, `${date}.md`);
  }

  private async readFileOrEmpty(filePath: string): Promise<string> {
    try {
      return await fs.readFile(filePath, "utf-8");
    } catch {
      return "";
    }
  }
}
