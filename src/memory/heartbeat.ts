import cron from "node-cron";
import fs from "node:fs/promises";
import path from "node:path";
import { createLogger } from "../utils/logger.js";

const log = createLogger("heartbeat");

interface HeartbeatState {
  [taskName: string]: string;
}

interface HeartbeatTask {
  name: string;
  cronExpr: string;
  task: cron.ScheduledTask;
}

export class HeartbeatManager {
  private statePath: string;
  private tasks: HeartbeatTask[] = [];
  private state: HeartbeatState = {};

  constructor(projectRoot: string) {
    this.statePath = path.join(projectRoot, "memory", "heartbeat-state.json");
  }

  async initialize(): Promise<void> {
    try {
      const raw = await fs.readFile(this.statePath, "utf-8");
      this.state = JSON.parse(raw) as HeartbeatState;
      log.info("Loaded heartbeat state", { tasks: Object.keys(this.state) });
    } catch {
      this.state = {};
    }
  }

  /** Register a recurring cron task. */
  register(
    name: string,
    cronExpr: string,
    callback: () => Promise<void>,
    timezone?: string
  ): void {
    if (!cron.validate(cronExpr)) {
      log.error("Invalid cron expression for task " + name + ": " + cronExpr);
      return;
    }

    const task = cron.schedule(
      cronExpr,
      async () => {
        log.info("Heartbeat firing: " + name);
        try {
          await callback();
          await this.updateCheck(name);
          log.info("Heartbeat complete: " + name);
        } catch (error) {
          log.error("Heartbeat failed: " + name, { error });
        }
      },
      {
        timezone: timezone || "America/New_York",
        scheduled: true,
      }
    );

    this.tasks.push({ name, cronExpr, task });
    log.info("Registered heartbeat: " + name + " on schedule " + cronExpr);
  }

  getLastCheck(taskName: string): Date | null {
    const timestamp = this.state[taskName];
    return timestamp ? new Date(timestamp) : null;
  }

  private async updateCheck(taskName: string): Promise<void> {
    this.state[taskName] = new Date().toISOString();
    try {
      await fs.writeFile(
        this.statePath,
        JSON.stringify(this.state, null, 2),
        "utf-8"
      );
    } catch (error) {
      log.warn("Failed to persist heartbeat state: " + String(error));
    }
  }

  stopAll(): void {
    for (const { name, task } of this.tasks) {
      task.stop();
      log.info("Stopped heartbeat: " + name);
    }
    this.tasks = [];
  }

  getStatus(): Array<{ name: string; cron: string; lastRun: string | null }> {
    return this.tasks.map(({ name, cronExpr }) => ({
      name,
      cron: cronExpr,
      lastRun: this.state[name] || null,
    }));
  }
}
