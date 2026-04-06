import axios from "axios";
import * as cheerio from "cheerio";
import {
  ICrawlerStrategy,
  CrawlResult,
  CrawlStepConfig,
  SelectorConfig,
} from "../core/interfaces/crawler.interface";
import { ILogger } from "../core/interfaces/logger.interface";

export class CssSelectorCrawler implements ICrawlerStrategy {
  readonly type = "css" as const;

  constructor(
    private logger: ILogger,
    private userAgent: string = "CrawlerBot/1.0"
  ) {}

  async crawl(url: string, config: CrawlStepConfig): Promise<CrawlResult> {
    const startTime = Date.now();
    const log = this.logger.child({ url, step: "css-crawl" });

    try {
      log.info("Fetching page");
      const response = await axios.get(url, {
        headers: {
          "User-Agent": this.userAgent,
          ...config.headers,
        },
        timeout: 30000,
      });

      const $ = cheerio.load(response.data);
      const data: Record<string, unknown> = {};

      if (config.selectors) {
        for (const [key, selectorConfig] of Object.entries(config.selectors)) {
          data[key] = this.extractSelector($, selectorConfig);
        }
      }

      const durationMs = Date.now() - startTime;
      log.info("Page crawled successfully", { duration: durationMs });

      return { url, success: true, data, durationMs };
    } catch (error) {
      const durationMs = Date.now() - startTime;
      const message =
        error instanceof Error ? error.message : "Unknown error";
      log.error("Crawl failed", { duration: durationMs, error: message });

      return {
        url,
        success: false,
        data: {},
        error: message,
        durationMs,
      };
    }
  }

  private extractSelector(
    $: cheerio.CheerioAPI,
    config: SelectorConfig
  ): unknown {
    if (config.multiple) {
      const results: unknown[] = [];
      $(config.selector).each((_, el) => {
        results.push(this.extractElement($, $(el), config));
      });
      return results;
    }

    const el = $(config.selector).first();
    if (el.length === 0) return null;
    return this.extractElement($, el, config);
  }

  private extractElement(
    $: cheerio.CheerioAPI,
    el: cheerio.Cheerio<any>,
    config: SelectorConfig
  ): unknown {
    if (config.children) {
      const result: Record<string, unknown> = {};
      for (const [key, childConfig] of Object.entries(config.children)) {
        const childEl = el.find(childConfig.selector);
        if (childConfig.multiple) {
          const items: unknown[] = [];
          childEl.each((_, child) => {
            items.push(this.extractValue($, $(child), childConfig));
          });
          result[key] = items;
        } else {
          result[key] = this.extractValue($, childEl.first(), childConfig);
        }
      }
      return result;
    }

    return this.extractValue($, el, config);
  }

  private extractValue(
    $: cheerio.CheerioAPI,
    el: cheerio.Cheerio<any>,
    config: SelectorConfig
  ): unknown {
    if (el.length === 0) return null;

    let value: string;
    if (config.attribute) {
      value = el.attr(config.attribute) ?? "";
    } else {
      value = el.text().trim();
    }

    if (config.transform) {
      return this.applyTransform(value, config.transform);
    }

    return value;
  }

  private applyTransform(value: string, transform: string): unknown {
    switch (transform) {
      case "number":
        return parseFloat(value.replace(/[^\d.-]/g, ""));
      case "integer":
        return parseInt(value.replace(/[^\d-]/g, ""), 10);
      case "boolean":
        return ["true", "yes", "1"].includes(value.toLowerCase());
      case "trim":
        return value.trim();
      case "lowercase":
        return value.toLowerCase();
      case "uppercase":
        return value.toUpperCase();
      case "json":
        try {
          return JSON.parse(value);
        } catch {
          return value;
        }
      default:
        return value;
    }
  }
}
