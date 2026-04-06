import axios, { AxiosRequestConfig } from "axios";
import {
  ICrawlerStrategy,
  CrawlResult,
  CrawlStepConfig,
} from "../core/interfaces/crawler.interface";
import { ILogger } from "../core/interfaces/logger.interface";

export class ApiCrawler implements ICrawlerStrategy {
  readonly type = "api" as const;

  constructor(
    private logger: ILogger,
    private userAgent: string = "CrawlerBot/1.0"
  ) {}

  async crawl(url: string, config: CrawlStepConfig): Promise<CrawlResult> {
    const startTime = Date.now();
    const log = this.logger.child({ url, step: "api-crawl" });

    try {
      log.info(`Calling API: ${config.method ?? "GET"} ${url}`);

      const axiosConfig: AxiosRequestConfig = {
        method: config.method ?? "GET",
        url,
        headers: {
          "User-Agent": this.userAgent,
          Accept: "application/json",
          ...config.headers,
        },
        data: config.body,
        timeout: 30000,
      };

      const response = await axios(axiosConfig);
      let data: Record<string, unknown>;

      if (config.responseMapping) {
        data = this.applyMapping(response.data, config.responseMapping);
      } else {
        data =
          typeof response.data === "object" && response.data !== null
            ? response.data
            : { value: response.data };
      }

      const durationMs = Date.now() - startTime;
      log.info("API call successful", {
        duration: durationMs,
        status: String(response.status),
      });

      return { url, success: true, data, durationMs };
    } catch (error) {
      const durationMs = Date.now() - startTime;
      const message =
        error instanceof Error ? error.message : "Unknown error";
      log.error("API call failed", { duration: durationMs, error: message });

      return {
        url,
        success: false,
        data: {},
        error: message,
        durationMs,
      };
    }
  }

  private applyMapping(
    data: unknown,
    mapping: Record<string, string>
  ): Record<string, unknown> {
    const result: Record<string, unknown> = {};

    for (const [outputKey, path] of Object.entries(mapping)) {
      result[outputKey] = this.getNestedValue(data, path);
    }

    return result;
  }

  private getNestedValue(obj: unknown, path: string): unknown {
    const parts = path.split(".");
    let current: unknown = obj;

    for (const part of parts) {
      if (current === null || current === undefined) return undefined;

      const arrayMatch = part.match(/^(\w+)\[(\d+)]$/);
      if (arrayMatch) {
        const [, key, indexStr] = arrayMatch;
        current = (current as Record<string, unknown>)[key];
        if (Array.isArray(current)) {
          current = current[parseInt(indexStr, 10)];
        } else {
          return undefined;
        }
      } else {
        current = (current as Record<string, unknown>)[part];
      }
    }

    return current;
  }
}
