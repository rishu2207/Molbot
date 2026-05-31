import type OpenAI from "openai";
import type { ToolRegistry } from "../tools/index.js";
import { createLogger } from "../utils/logger.js";
import { formatErrorForUser } from "../utils/errors.js";

const log = createLogger("executor");

export interface ExecutionResult {
  messages: OpenAI.Chat.Completions.ChatCompletionToolMessageParam[];
  hadErrors: boolean;
}

export class AgentExecutor {
  constructor(private toolRegistry: ToolRegistry) {}

  /** Execute all tool calls from an LLM response sequentially. */
  async executeToolCalls(
    toolCalls: OpenAI.Chat.Completions.ChatCompletionMessageToolCall[]
  ): Promise<ExecutionResult> {
    const messages: OpenAI.Chat.Completions.ChatCompletionToolMessageParam[] = [];
    let hadErrors = false;

    for (const toolCall of toolCalls) {
      const { name } = toolCall.function;
      let args: Record<string, unknown>;

      try {
        args = JSON.parse(toolCall.function.arguments);
      } catch {
        messages.push({
          role: "tool", tool_call_id: toolCall.id,
          content: `Error: Invalid JSON arguments: ${toolCall.function.arguments}`,
        });
        hadErrors = true;
        continue;
      }

      log.info(`Executing tool: ${name}`);
      const startTime = Date.now();

      try {
        const result = await this.toolRegistry.executeTool(name, args);
        log.info(`Tool ${name} completed in ${Date.now() - startTime}ms`);
        messages.push({ role: "tool", tool_call_id: toolCall.id, content: result });
      } catch (error) {
        log.error(`Tool ${name} failed after ${Date.now() - startTime}ms:`, { error });
        messages.push({ role: "tool", tool_call_id: toolCall.id, content: `Error: ${formatErrorForUser(error)}` });
        hadErrors = true;
      }
    }

    return { messages, hadErrors };
  }
}
