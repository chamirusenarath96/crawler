import { ILogger, LogContext } from "../../src/core/interfaces/logger.interface";

export class MockLogger implements ILogger {
  logs: Array<{ level: string; message: string; context?: LogContext }> = [];

  debug(message: string, context?: LogContext): void {
    this.logs.push({ level: "debug", message, context });
  }

  info(message: string, context?: LogContext): void {
    this.logs.push({ level: "info", message, context });
  }

  warn(message: string, context?: LogContext): void {
    this.logs.push({ level: "warn", message, context });
  }

  error(message: string, context?: LogContext): void {
    this.logs.push({ level: "error", message, context });
  }

  fatal(message: string, context?: LogContext): void {
    this.logs.push({ level: "fatal", message, context });
  }

  child(_context: LogContext): ILogger {
    return this;
  }

  clear(): void {
    this.logs = [];
  }

  hasLog(level: string, messagePattern: string | RegExp): boolean {
    return this.logs.some(
      (log) =>
        log.level === level &&
        (typeof messagePattern === "string"
          ? log.message.includes(messagePattern)
          : messagePattern.test(log.message))
    );
  }
}
