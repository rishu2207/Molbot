import OpenAI from "openai";
import type { MemoryManager } from "../memory/index.js";
import type { RAGManager } from "../rag/index.js";
import type { ToolRegistry } from "../tools/index.js";
import { AgentPlanner } from "./planner.js";
import { AgentExecutor } from "./executor.js";
import { config } from "../utils/config.js";
import { createLogger } from "../utils/logger.js";
import { AgentError, formatErrorForUser } from "../utils/errors.js";

const log = createLogger("agent");

const MAX_ITERATIONS = 10;

export class Agent {
  private openai: OpenAI;
  private planner: AgentPlanner;
  private executor: AgentExecutor;

  constructor(
    private memory: MemoryManager,
    private rag: RAGManager,
    private tools: ToolRegistry
  ) {
    this.openai = new OpenAI({ apiKey: config.openai.apiKey });
    this.planner = new AgentPlanner();
    this.executor = new AgentExecutor(tools);
  }

  /** Main entry point. Runs the full agentic loop for a user message. */
  async handleMessage(userId: string, text: string, channelId: string): Promise<string> {
    log.info(`Processing message from ${userId}: "${text.substring(0, 80)}"`);

    try {
      const memoryContext = await this.memory.buildContext(userId);

      let ragContext = "";
      if (this.rag.isReady && this.rag.shouldUseRAG(text)) {
        ragContext = await this.rag.query(text);
      }

      const toolDefinitions = this.tools.getAllDefinitions();
      const toolNames = toolDefinitions.map((t) => t.function.name);
      const plan = this.planner.buildPlan(text, memoryContext, ragContext, toolNames);

      const response = await this.runAgenticLoop(plan.messages, toolDefinitions);
      await this.memory.recordInteraction(userId, text, response);

      return response;
    } catch (error) {
      log.error("Agent error:", { error, userId });
      try {
        await this.memory.longTerm.appendToDaily(`ERROR [${userId}]: ${error}`);
      } catch { /* don't cascade */ }
      return formatErrorForUser(error);
    }
  }

  private async runAgenticLoop(
    messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[],
    toolDefinitions: OpenAI.Chat.Completions.ChatCompletionTool[]
  ): Promise<string> {
    let iteration = 0;

    while (iteration < MAX_ITERATIONS) {
      iteration++;

      const response = await this.openai.chat.completions.create({
        model: config.openai.model,
        messages,
        tools: toolDefinitions.length > 0 ? toolDefinitions : undefined,
        temperature: 0.7,
        max_tokens: 4096,
      });

      const choice = response.choices[0];
      if (!choice) throw new AgentError("LLM returned no choices");

      const assistantMessage = choice.message;

      if (assistantMessage.tool_calls?.length) {
        log.info(`Tool calls requested: ${assistantMessage.tool_calls.map((tc) => tc.function.name).join(", ")}`);
        messages.push(assistantMessage);

        const executionResult = await this.executor.executeToolCalls(assistantMessage.tool_calls);
        messages.push(...executionResult.messages);
        continue;
      }

      return assistantMessage.content || "Request processed.";
    }

    throw new AgentError(`Agent loop exceeded ${MAX_ITERATIONS} iterations.`);
  }
}
