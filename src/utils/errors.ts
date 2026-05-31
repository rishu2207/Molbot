export class AppError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "AppError";
  }
}

export class AgentError extends AppError {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "AgentError";
  }
}

export class ToolExecutionError extends AppError {
  public readonly toolName: string;

  constructor(message: string, toolName: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "ToolExecutionError";
    this.toolName = toolName;
  }
}

export class RAGError extends AppError {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "RAGError";
  }
}

export class MemoryError extends AppError {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "MemoryError";
  }
}

export function formatErrorForUser(error: unknown): string {
  if (error instanceof ToolExecutionError) {
    return `Tool "${error.toolName}" failed: ${error.message}`;
  }
  if (error instanceof AppError) {
    return error.message;
  }
  if (error instanceof Error) {
    return `Unexpected error: ${error.message}`;
  }
  return "An unknown error occurred.";
}
