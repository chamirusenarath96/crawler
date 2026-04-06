export type LogLevel = "debug" | "info" | "warn" | "error" | "fatal";

export interface LogContext {
  specId?: string;
  url?: string;
  step?: string;
  duration?: number;
  [key: string]: unknown;
}

export interface ILogger {
  debug(message: string, context?: LogContext): void;
  info(message: string, context?: LogContext): void;
  warn(message: string, context?: LogContext): void;
  error(message: string, context?: LogContext): void;
  fatal(message: string, context?: LogContext): void;
  child(context: LogContext): ILogger;
}
