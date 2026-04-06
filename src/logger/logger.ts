import pino from "pino";
import { ILogger, LogContext, LogLevel } from "../core/interfaces/logger.interface";

export class Logger implements ILogger {
  private pino: pino.Logger;

  constructor(options?: { level?: LogLevel; pretty?: boolean; name?: string }) {
    const level = options?.level ?? "info";
    const pretty = options?.pretty ?? process.env.NODE_ENV !== "production";

    this.pino = pino({
      level,
      name: options?.name,
      ...(pretty
        ? {
            transport: {
              target: "pino-pretty",
              options: {
                colorize: true,
                translateTime: "SYS:standard",
                ignore: "pid,hostname",
                messageFormat: "{msg}",
                singleLine: false,
              },
            },
          }
        : {}),
      formatters: {
        level(label) {
          return { level: label };
        },
      },
      timestamp: pino.stdTimeFunctions.isoTime,
    });
  }

  debug(message: string, context?: LogContext): void {
    this.pino.debug(context ?? {}, message);
  }

  info(message: string, context?: LogContext): void {
    this.pino.info(context ?? {}, message);
  }

  warn(message: string, context?: LogContext): void {
    this.pino.warn(context ?? {}, message);
  }

  error(message: string, context?: LogContext): void {
    this.pino.error(context ?? {}, message);
  }

  fatal(message: string, context?: LogContext): void {
    this.pino.fatal(context ?? {}, message);
  }

  child(context: LogContext): ILogger {
    const childLogger = new Logger();
    childLogger.pino = this.pino.child(context);
    return childLogger;
  }
}
