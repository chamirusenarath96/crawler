import { ICrawlerStrategy } from "../core/interfaces/crawler.interface";
import { ILogger } from "../core/interfaces/logger.interface";
import { CssSelectorCrawler } from "./css-selector.crawler";
import { ApiCrawler } from "./api.crawler";

export class CrawlerFactory {
  private strategies: Map<string, ICrawlerStrategy> = new Map();

  constructor(private logger: ILogger, private userAgent: string) {
    this.strategies.set("css", new CssSelectorCrawler(logger, userAgent));
    this.strategies.set("api", new ApiCrawler(logger, userAgent));
  }

  get(type: string): ICrawlerStrategy {
    const strategy = this.strategies.get(type);
    if (!strategy) {
      throw new Error(
        `Unknown crawler type: "${type}". Available: ${[...this.strategies.keys()].join(", ")}`
      );
    }
    return strategy;
  }

  register(type: string, strategy: ICrawlerStrategy): void {
    this.strategies.set(type, strategy);
    this.logger.info(`Registered custom crawler strategy: ${type}`);
  }
}
